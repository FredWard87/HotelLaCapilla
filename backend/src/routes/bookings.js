const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const Booking = require('../models/Booking');
const { generateVoucherPDF } = require('../services/pdfService');

// POST /api/bookings/payment-intent -> Crear Payment Intent
router.post('/payment-intent', bookingController.createPaymentIntent);

// POST /api/bookings -> Crear reserva (procesa pago inicial 50%)
router.post('/', bookingController.createBooking);

// GET /api/bookings/download/:bookingId -> Descargar voucher PDF
router.get('/download/:bookingId', async (req, res, next) => {
  try {
    const { bookingId } = req.params;
    const booking = await Booking.findOne({ bookingId }).lean();

    if (!booking) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const pdfBuffer = await generateVoucherPDF(booking);
    
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Voucher_${bookingId}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
});

// GET /api/bookings/:bookingId -> Obtener detalles de reserva
router.get('/:bookingId', bookingController.getBooking);

// GET /api/bookings -> Obtener todas las reservas (admin)
router.get('/', bookingController.getAllBookings);

// PATCH /api/bookings/:bookingId/mark-paid -> Marcar segunda noche pagada
router.patch('/:bookingId/mark-paid', bookingController.markSecondNightPaid);

module.exports = router;
