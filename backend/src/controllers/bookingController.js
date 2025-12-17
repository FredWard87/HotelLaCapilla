const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const Booking = require('../models/Booking');
const { v4: uuidv4 } = require('uuid');
const { generateAndSendVoucher } = require('../services/pdfService');

// Generar ID único para reserva
const generateBookingId = () => `LC-${new Date().getFullYear()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

// Crear Payment Intent con Stripe
exports.createPaymentIntent = async (req, res, next) => {
  try {
    const { amount, currency = 'mxn' } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({ error: 'Invalid amount' });
    }

    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(amount * 100), // Stripe usa centavos
      currency: currency.toLowerCase(),
      payment_method_types: ['card'],
    });

    res.json({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
    });
  } catch (error) {
    next(error);
  }
};

// Procesar reserva completa (pago inicial 50%)
exports.createBooking = async (req, res, next) => {
  try {
    const {
      roomId,
      roomName,
      guestInfo,
      checkIn,
      checkOut,
      nights,
      pricePerNight,
      paymentIntentId,
      paymentMethodId,
    } = req.body;

    // Validaciones
    if (!roomId || !guestInfo || !checkIn || !checkOut || !nights || !pricePerNight) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Calcular precios
    const subtotal = pricePerNight * nights;
    const tax = subtotal * 0.16; // IVA 16%
    const totalPrice = subtotal + tax;

    // --- Verificar disponibilidad antes de crear reserva ---
    const Room = require('../models/Room');
    const startDate = new Date(checkIn);
    const endDate = new Date(checkOut);

    const roomDoc = await Room.findById(roomId);
    if (!roomDoc) return res.status(404).json({ error: 'Room not found' });

    // Contar reservas activas que se solapan
    const overlappingBookings = await Booking.countDocuments({
      roomId: roomDoc._id,
      status: 'active',
      $or: [
        { checkIn: { $lt: endDate }, checkOut: { $gt: startDate } }
      ]
    });

    // Contar bloqueos que se solapan
    const blockedOverlaps = (roomDoc.blockedDates || []).filter(b => {
      const bStart = new Date(b.start);
      const bEnd = new Date(b.end);
      return !(bEnd <= startDate || bStart >= endDate);
    }).length;

    const availableUnits = Math.max(0, (roomDoc.totalUnits || 1) - overlappingBookings - blockedOverlaps);
    if (availableUnits <= 0) {
      return res.status(409).json({ error: 'No availability for selected dates', availableUnits: 0 });
    }

    // Lógica de pagos:
    // - Si la reserva es de 1 noche: cobrar el total ahora (no hay segunda noche pendiente)
    // - Si la reserva es de 2 o más noches: cobrar 50% inicial y 50% pendiente en recepción
    let initialPayment, secondNightPayment;
    if (Number(nights) === 1) {
      initialPayment = totalPrice;
      secondNightPayment = 0;
    } else {
      initialPayment = totalPrice * 0.5;
      secondNightPayment = totalPrice * 0.5;
    }

    // Generar ID de reserva
    const bookingId = generateBookingId();

    // Confirmar Payment Intent si existe
    let stripeChargeId = null;
    if (paymentIntentId) {
      try {
        const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
        if (paymentIntent.status === 'succeeded') {
          stripeChargeId = paymentIntent.latest_charge;
        } else {
          return res.status(400).json({ error: 'Payment not completed. Status: ' + paymentIntent.status });
        }
      } catch (stripeErr) {
        console.error('Error verificando Payment Intent:', stripeErr);
        return res.status(400).json({ error: 'Failed to verify payment' });
      }
    }

    // Determinar estado de pago según si se cobró el total o sólo el 50%
    let paymentStatus;
    if (initialPayment === totalPrice) {
      paymentStatus = stripeChargeId ? 'completed' : 'pending';
    } else {
      paymentStatus = stripeChargeId ? 'partial' : 'pending';
    }

    // Crear documento de reserva
    const booking = new Booking({
      bookingId,
      roomId,
      roomName,
      guestInfo,
      checkIn: new Date(checkIn),
      checkOut: new Date(checkOut),
      nights,
      pricePerNight,
      subtotal,
      tax,
      totalPrice,
      initialPayment,
      secondNightPayment,
      paymentStatus,
      stripePaymentIntentId: paymentIntentId,
      stripeChargeId,
      secondNightNoteId: secondNightPayment > 0 ? `NOTE-${bookingId}-2ND-NIGHT` : null,
    });

    await booking.save();

    // 🎫 Generar y enviar voucher PDF automáticamente (sin esperar)
    generateAndSendVoucher(booking).catch(err => {
      console.error('⚠️ Error generando voucher:', err.message);
      // No fallar la reserva si el email falla
    });

    res.json({
      success: true,
      bookingId,
      booking,
      message: '✅ Reserva confirmada. Se ha cobrado el 50% inicial. Revisa tu email para el voucher.',
      secondNightNote: {
        id: booking.secondNightNoteId,
        amount: secondNightPayment,
        message: `Pagar $${secondNightPayment.toFixed(2)} MXN en recepción el día ${new Date(checkOut).toLocaleDateString('es-MX')}`,
      },
    });
  } catch (error) {
    console.error('Booking error:', error);
    next(error);
  }
};

// Obtener booking por ID
exports.getBooking = async (req, res, next) => {
  try {
    const { bookingId } = req.params;
    const booking = await Booking.findOne({ bookingId }).populate('roomId');

    if (!booking) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    res.json(booking);
  } catch (error) {
    next(error);
  }
};

// Obtener todas las reservas (admin)
exports.getAllBookings = async (req, res, next) => {
  try {
    const bookings = await Booking.find().populate('roomId').sort({ createdAt: -1 });
    res.json(bookings);
  } catch (error) {
    next(error);
  }
};

// Marcar segunda noche como pagada
exports.markSecondNightPaid = async (req, res, next) => {
  try {
    const { bookingId } = req.params;

    const booking = await Booking.findOneAndUpdate(
      { bookingId },
      { secondNightNotePaid: true, paymentStatus: 'completed' },
      { new: true }
    );

    if (!booking) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    res.json({
      success: true,
      booking,
      message: '✅ Segunda noche pagada.',
    });
  } catch (error) {
    next(error);
  }
};
