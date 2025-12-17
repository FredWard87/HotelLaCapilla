const Room = require('../models/Room');
const Booking = require('../models/Booking');

// List rooms with inventory and blocked dates
exports.listRoomsAdmin = async (req, res, next) => {
  try {
    const rooms = await Room.find().sort({ createdAt: -1 });
    res.json(rooms);
  } catch (err) {
    next(err);
  }
};

// Create a new room type
exports.createRoom = async (req, res, next) => {
  try {
    const payload = req.body;
    const room = new Room(payload);
    await room.save();
    res.status(201).json({ success: true, room });
  } catch (err) {
    next(err);
  }
};

// Update room metadata (price, description, totalUnits, etc.)
exports.updateRoom = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    const room = await Room.findByIdAndUpdate(id, updates, { new: true });
    if (!room) return res.status(404).json({ error: 'Room not found' });
    res.json({ success: true, room });
  } catch (err) {
    next(err);
  }
};

// Delete a room type (soft-delete would be safer but provide hard-delete option)
exports.deleteRoom = async (req, res, next) => {
  try {
    const { id } = req.params;
    const room = await Room.findByIdAndDelete(id);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    // Optionally cancel/remove related future bookings -- keep simple: warn client
    res.json({ success: true, message: 'Room deleted' });
  } catch (err) {
    next(err);
  }
};

// Block a date range for a room type
exports.blockDates = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { start, end, reason } = req.body;
    if (!start || !end) return res.status(400).json({ error: 'start and end are required' });
    const room = await Room.findById(id);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    room.blockedDates.push({ start: new Date(start), end: new Date(end), reason });
    await room.save();
    res.json({ success: true, room });
  } catch (err) {
    next(err);
  }
};

// Unblock (remove) a blocked range by its index or id
exports.unblockDates = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { blockedId } = req.body;
    const room = await Room.findById(id);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!blockedId) return res.status(400).json({ error: 'blockedId required' });
    room.blockedDates = room.blockedDates.filter(b => String(b._id) !== String(blockedId));
    await room.save();
    res.json({ success: true, room });
  } catch (err) {
    next(err);
  }
};

// Set total units inventory
exports.setInventory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { totalUnits } = req.body;
    if (typeof totalUnits !== 'number') return res.status(400).json({ error: 'totalUnits must be number' });
    const room = await Room.findByIdAndUpdate(id, { totalUnits }, { new: true });
    res.json({ success: true, room });
  } catch (err) {
    next(err);
  }
};

// Check availability for a room type between dates (returns available units)
exports.checkAvailability = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { start, end } = req.query;
    if (!start || !end) return res.status(400).json({ error: 'start and end required' });

    const room = await Room.findById(id);
    if (!room) return res.status(404).json({ error: 'Room not found' });

    const startDate = new Date(start);
    const endDate = new Date(end);

    // Count overlapping bookings for this room type in the date range
    const overlappingBookings = await Booking.countDocuments({
      roomId: room._id,
      status: 'active',
      $or: [
        { checkIn: { $lt: endDate }, checkOut: { $gt: startDate } }
      ]
    });

    // Count blocked ranges overlapping
    const blockedOverlaps = room.blockedDates.filter(b => !(new Date(b.end) <= startDate || new Date(b.start) >= endDate)).length;

    const available = Math.max(0, room.totalUnits - overlappingBookings - blockedOverlaps);
    res.json({ available, totalUnits: room.totalUnits, overlappingBookings, blockedOverlaps });
  } catch (err) {
    next(err);
  }
};
