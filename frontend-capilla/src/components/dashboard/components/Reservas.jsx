import React, { useEffect, useState, useMemo } from 'react';
import {
  Paper,
  Typography,
  Stack,
  Box,
  TextField,
  Button,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TableContainer,
  Chip,
  Snackbar,
  Alert,
  Switch,
  FormControlLabel,
} from '@mui/material';

import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DateCalendar, PickersDay } from '@mui/x-date-pickers';

import dayjs from 'dayjs';
import PhoneIcon from '@mui/icons-material/Phone';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import LocalHotelIcon from '@mui/icons-material/LocalHotel';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import EventIcon from '@mui/icons-material/Event';

import { lsService } from './lsService';

function isoDateOnly(dt) { 
  if (!dt) return '';
  return new Date(dt).toISOString().slice(0,10); 
}

function toISOStart(dateStr){ 
  if (!dateStr) return '';
  return new Date(dateStr+'T00:00:00').toISOString(); 
}

function toISOEnd(dateStr){ 
  if (!dateStr) return '';
  const d = new Date(dateStr+'T00:00:00'); 
  d.setDate(d.getDate()+1); 
  return d.toISOString(); 
}

function overlaps(aStart, aEnd, bStart, bEnd){ 
  if (!aStart || !aEnd || !bStart || !bEnd) return false;
  return (new Date(aStart) < new Date(bEnd)) && (new Date(aEnd) > new Date(bStart)); 
}

function computeAvailabilityForRange(room, reservas, blocks, fromISO, toISO){
  if (!fromISO || !toISO) return room?.cantidadDisponible || 0;
  
  const activeStates = ['Pendiente','Confirmada','Check-in'];
  let reservasActivas = 0;
  reservas.forEach(r => {
    if (r.idHabitacion !== room._id) return;
    if (!activeStates.includes(r.estado)) return;
    if (overlaps(fromISO, toISO, r.fechaCheckIn, r.fechaCheckOut)){
      reservasActivas += 1;
    }
  });

  let bloqueos = 0;
  blocks.forEach(b => {
    if (b.idHabitacion !== room._id) return;
    if (!b.activo) return;
    if (overlaps(fromISO, toISO, b.fechaInicio, b.fechaFin)){
      if (b.blockAll) bloqueos += Number(room.cantidadDisponible || 0);
      else bloqueos += Number(b.cantidadBloqueada || 0);
    }
  });

  const totalBlocked = Math.min(Number(room.cantidadDisponible || 0), reservasActivas + bloqueos);
  return Math.max(0, Number(room.cantidadDisponible || 0) - totalBlocked);
}

export function Reservas(){
  const [rooms, setRooms] = useState([]);
  const [reservas, setReservas] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [clientes, setClientes] = useState([]);

  // form
  const [openNew, setOpenNew] = useState(false);
  const [origin, setOrigin] = useState('RECEPCION');
  const [clienteName, setClienteName] = useState('');
  const [clienteEmail, setClienteEmail] = useState('');
  const [clientePhone, setClientePhone] = useState('');
  const [habitacionId, setHabitacionId] = useState('');
  const [fechaIn, setFechaIn] = useState('');
  const [fechaOut, setFechaOut] = useState('');
  const [adultos, setAdultos] = useState(2);
  const [ninos, setNinos] = useState(0);
  const [monto, setMonto] = useState(0);
  const [useCalendar, setUseCalendar] = useState(false);

  // Calendario state
  const [range, setRange] = useState([null, null]);

  const [snack, setSnack] = useState({ open:false, severity:'info', message:'' });

  useEffect(()=>{
    setRooms(lsService.getRooms() || []);
    setReservas(lsService.getReservas() || []);
    setBlocks(lsService.getBlocks() || []);
    setClientes(lsService.getClientes() || []);
    const unsub = lsService.subscribe(({ key, value }) => {
      if (key === lsService.KEYS.ROOMS) setRooms(value || []);
      if (key === lsService.KEYS.RESERVAS) setReservas(value || []);
      if (key === lsService.KEYS.BLOCKS) setBlocks(value || []);
      if (key === lsService.KEYS.CLIENTES) setClientes(value || []);
    });
    return () => unsub();
  },[]);

  // Inicializar fechas cuando se abre el diálogo
  useEffect(() => {
    if (openNew) {
      const today = dayjs().add(1, 'day');
      const tomorrow = today.add(1, 'day');
      setFechaIn(today.format('YYYY-MM-DD'));
      setFechaOut(tomorrow.format('YYYY-MM-DD'));
      setRange([today, tomorrow]);
    }
  }, [openNew]);

  // compute noches entre fechas
  const nights = useMemo(() => {
    if (!fechaIn || !fechaOut) return 0;
    const a = new Date(fechaIn);
    const b = new Date(fechaOut);
    const diff = Math.max(0, Math.ceil((b - a) / (1000*60*60*24)));
    return diff;
  }, [fechaIn, fechaOut]);

  // update monto cada vez que cambia habitación o noches
  useEffect(() => {
    if (!habitacionId || !fechaIn || !fechaOut || nights <= 0) {
      setMonto(0);
      return;
    }
    
    const room = rooms.find(r => r._id === habitacionId);
    if (room) {
      setMonto(Number((room.precioPorNoche || 0) * nights));
    } else {
      setMonto(0);
    }
  }, [habitacionId, nights, rooms, fechaIn, fechaOut]);

  // calcular disponibilidad
  function checkAvailability(hId, from, to){
    if (!hId || !from || !to) return 0;
    const room = rooms.find(rr=> rr._id === hId);
    if (!room) return 0;
    return computeAvailabilityForRange(room, reservas, blocks, toISOStart(from), toISOEnd(to));
  }

  // Obtener fechas bloqueadas o reservadas para la habitación seleccionada
  function getUnavailableDates(roomId) {
    if (!roomId) return [];
    const room = rooms.find(r => r._id === roomId);
    if (!room) return [];

    const unavailableDates = new Set();
    const activeStates = ['Pendiente','Confirmada','Check-in'];
    
    // Verificar bloqueos
    blocks.forEach(block => {
      if (block.idHabitacion === roomId && block.activo) {
        let current = dayjs(block.fechaInicio);
        const end = dayjs(block.fechaFin);
        while (current.isBefore(end, 'day') || current.isSame(end, 'day')) {
          unavailableDates.add(current.format('YYYY-MM-DD'));
          current = current.add(1, 'day');
        }
      }
    });

    // Verificar reservas activas
    reservas.forEach(reserva => {
      if (reserva.idHabitacion === roomId && activeStates.includes(reserva.estado)) {
        let current = dayjs(reserva.fechaCheckIn);
        const end = dayjs(reserva.fechaCheckOut);
        // No incluir la fecha de checkout (exclusiva)
        while (current.isBefore(end, 'day')) {
          unavailableDates.add(current.format('YYYY-MM-DD'));
          current = current.add(1, 'day');
        }
      }
    });

    return Array.from(unavailableDates);
  }

  function isDayUnavailable(day, roomId) {
    if (!roomId) return false;
    const unavailableDates = getUnavailableDates(roomId);
    return unavailableDates.includes(day.format('YYYY-MM-DD'));
  }

  function isInRange(day, start, end) {
    if (!start || !end) return false;
    return (day.isAfter(start, 'day') || day.isSame(start, 'day')) &&
           (day.isBefore(end, 'day') || day.isSame(end, 'day'));
  }

  function isStartOrEnd(day, start, end) {
    if (!start || !end) return false;
    return day.isSame(start, 'day') || day.isSame(end, 'day');
  }

  function handleCalendarDayClick(day) {
    // Validar si la habitación está seleccionada
    if (!habitacionId) {
      setSnack({ 
        open: true, 
        severity: 'error', 
        message: 'Por favor, seleccione una habitación primero' 
      });
      return;
    }

    // Verificar si el día está disponible
    if (isDayUnavailable(day, habitacionId)) {
      setSnack({ 
        open: true, 
        severity: 'error', 
        message: 'Esta fecha no está disponible. Por favor, seleccione otra fecha.' 
      });
      return;
    }

    // Si no hay rango seleccionado o ya tenemos un rango completo, empezar nuevo rango
    if (!range[0] || (range[0] && range[1])) {
      setRange([day, null]);
      setFechaIn(day.format('YYYY-MM-DD'));
      setFechaOut('');
    } else {
      // Tenemos el inicio, seleccionar el fin
      const start = range[0];
      
      // Validar que el fin sea después del inicio
      if (day.isBefore(start, 'day')) {
        setSnack({ 
          open: true, 
          severity: 'error', 
          message: 'La fecha de check-out debe ser posterior a la fecha de check-in' 
        });
        return;
      }

      // Verificar que todas las fechas intermedias estén disponibles
      let current = start.add(1, 'day');
      const unavailableDates = getUnavailableDates(habitacionId);
      let hasUnavailable = false;
      
      while (current.isBefore(day, 'day')) {
        if (unavailableDates.includes(current.format('YYYY-MM-DD'))) {
          hasUnavailable = true;
          break;
        }
        current = current.add(1, 'day');
      }

      if (hasUnavailable) {
        setSnack({ 
          open: true, 
          severity: 'error', 
          message: 'Hay fechas no disponibles dentro del rango seleccionado' 
        });
        return;
      }

      // Si el día final no está disponible
      if (isDayUnavailable(day, habitacionId)) {
        setSnack({ 
          open: true, 
          severity: 'error', 
          message: 'La fecha de check-out no está disponible' 
        });
        return;
      }

      setRange([start, day]);
      setFechaIn(start.format('YYYY-MM-DD'));
      setFechaOut(day.format('YYYY-MM-DD'));
    }
  }

  // Actualizar disponibilidad en tiempo real cuando cambian las fechas
  const currentAvailability = useMemo(() => {
    if (!habitacionId || !fechaIn || !fechaOut) return 0;
    return checkAvailability(habitacionId, fechaIn, fechaOut);
  }, [habitacionId, fechaIn, fechaOut, reservas, blocks, rooms]);

  function handleCreateReservation(e){
    e.preventDefault();
    if (!habitacionId) return setSnack({ open:true, severity:'error', message:'Seleccione habitación' });
    if (!fechaIn || !fechaOut) return setSnack({ open:true, severity:'error', message:'Seleccione fechas válidas' });
    
    if (new Date(fechaOut) <= new Date(fechaIn)) return setSnack({ open:true, severity:'error', message:'Fecha check-out debe ser después de check-in' });

    if (currentAvailability <= 0){
      return setSnack({ open:true, severity:'error', message:'No hay disponibilidad para el rango seleccionado' });
    }

    // Verificar todas las fechas del rango
    const unavailableDates = getUnavailableDates(habitacionId);
    let current = dayjs(fechaIn);
    const end = dayjs(fechaOut);
    while (current.isBefore(end, 'day')) {
      if (unavailableDates.includes(current.format('YYYY-MM-DD'))) {
        return setSnack({ 
          open: true, 
          severity: 'error', 
          message: `La fecha ${current.format('DD/MM/YYYY')} no está disponible` 
        });
      }
      current = current.add(1, 'day');
    }

    // crear o buscar cliente
    let cliente = clientes.find(c => c.email && clienteEmail && c.email.toLowerCase() === clienteEmail.toLowerCase());
    if (!cliente){
      cliente = { _id: 'cli-' + Date.now(), nombre: clienteName || 'Cliente', email: clienteEmail, telefono: clientePhone };
      const nextClientes = [cliente, ...clientes];
      setClientes(nextClientes);
      lsService.saveClientes(nextClientes);
    }

    const newRes = {
      _id: 'res-' + Date.now(),
      idCliente: cliente._id,
      idHabitacion: habitacionId,
      fechaCheckIn: toISOStart(fechaIn),
      fechaCheckOut: toISOStart(fechaOut),
      huespedes: { adultos: Number(adultos), ninos: Number(ninos) },
      serviciosAdicionales: [],
      montoTotal: Number(monto) || 0,
      estado: 'Confirmada',
      fechaCreacion: new Date().toISOString(),
      origenReserva: origin,
      createdBy: 'personal',
      notas: [{ autor: 'system', texto: `Reserva creada (${origin})`, createdAt: new Date().toISOString() }],
    };

    const updatedReservas = [...reservas, newRes];
    // Re-check availability using updatedReservas
    const postAvail = computeAvailabilityForRange(
      rooms.find(r=> r._id===habitacionId), 
      updatedReservas, 
      blocks, 
      toISOStart(fechaIn), 
      toISOEnd(fechaOut)
    );
    
    if (postAvail < 0) {
      return setSnack({ open:true, severity:'error', message:'Error: no hay disponibilidad suficiente' });
    }

    setReservas(updatedReservas);
    lsService.saveReservas(updatedReservas);
    setSnack({ open:true, severity:'success', message:'Reserva creada correctamente' });
    setOpenNew(false);
    
    // Reset form
    setClienteName('');
    setClienteEmail('');
    setClientePhone('');
    setHabitacionId('');
    setFechaIn('');
    setFechaOut('');
    setAdultos(2);
    setNinos(0);
    setMonto(0);
    setUseCalendar(false);
    setRange([null, null]);
  }

  function handleConfirm(res) {
    if (!window.confirm('Confirmar reserva?')) return;
    const next = reservas.map(r => r._id === res._id ? { ...r, estado: 'Confirmada', updatedAt: new Date().toISOString() } : r);
    setReservas(next);
    lsService.saveReservas(next);
    setSnack({ open:true, severity:'success', message:'Reserva confirmada' });
  }

  function chipColorForEstado(estado) {
    if (!estado) return 'default';
    if (estado === 'Cancelada') return 'error';
    if (estado === 'Confirmada') return 'success';
    if (estado === 'Check-in') return 'primary';
    return 'warning';
  }

  // compute availability label for select (based on current selected dates)
  function availabilityLabelForRoom(r) {
    try {
      if (!fechaIn || !fechaOut) {
        return `Total: ${r.cantidadDisponible}`;
      }
      const avail = computeAvailabilityForRange(r, reservas, blocks, toISOStart(fechaIn), toISOEnd(fechaOut));
      return `Disponibles: ${avail}`;
    } catch {
      return `Total: ${r.cantidadDisponible}`;
    }
  }

  const today = dayjs().format('YYYY-MM-DD');

  return (
    <Paper elevation={2} sx={{ p:3 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb:2 }}>
        <LocalHotelIcon />
        <Typography variant="h6">Panel para personal — Reservas internas</Typography>
      </Stack>

      <Typography sx={{ mb:2 }}>Registrar reservas realizadas por teléfono, WhatsApp o recepción. El sistema revisa disponibilidad antes de confirmar para evitar sobreventa.</Typography>

      <Box sx={{ display:'flex', gap:2, mb:2 }}>
        <Button startIcon={<PhoneIcon />} variant="contained" onClick={()=>{ 
          setOrigin('TELEFONO'); 
          setOpenNew(true); 
        }}>Reservar (Teléfono)</Button>
        <Button startIcon={<WhatsAppIcon />} variant="contained" onClick={()=>{ 
          setOrigin('WHATSAPP'); 
          setOpenNew(true); 
        }}>Reservar (WhatsApp)</Button>
        <Button startIcon={<LocalHotelIcon />} variant="contained" onClick={()=>{ 
          setOrigin('RECEPCION'); 
          setOpenNew(true); 
        }}>Reservar (Recepción)</Button>
      </Box>

      {/* Lista de reservas recientes */}
      <Box>
        <Typography variant="subtitle1" sx={{ mb:1 }}>Reservas recientes</Typography>
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>ID</TableCell>
                <TableCell>Cliente</TableCell>
                <TableCell>Hab.</TableCell>
                <TableCell>Fechas</TableCell>
                <TableCell>Estado</TableCell>
                <TableCell>Origen</TableCell>
                <TableCell>Acciones</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {reservas.slice().reverse().map(r => {
                const cliente = clientes.find(c=>c._id===r.idCliente) || { nombre: '—' };
                const room = rooms.find(rr=> rr._id === r.idHabitacion) || { nombre: '—' };
                return (
                  <TableRow key={r._id}>
                    <TableCell>{r._id}</TableCell>
                    <TableCell>{cliente.nombre}</TableCell>
                    <TableCell>{room.nombre}</TableCell>
                    <TableCell>{r.fechaCheckIn.slice(0,10)} → {r.fechaCheckOut.slice(0,10)}</TableCell>
                    <TableCell><Chip label={r.estado} color={chipColorForEstado(r.estado)} /></TableCell>
                    <TableCell>{r.origenReserva}</TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={1}>
                        {r.estado !== 'Confirmada' && r.estado !== 'Cancelada' && (
                          <Button size="small" startIcon={<CheckCircleIcon />} onClick={() => handleConfirm(r)}>Confirmar</Button>
                        )}
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>

      {/* Dialog crear reserva */}
      <Dialog open={openNew} onClose={()=>{
        setOpenNew(false);
        setUseCalendar(false);
        setRange([null, null]);
      }} maxWidth="md" fullWidth>
        <DialogTitle>
          <Stack direction="row" alignItems="center" spacing={1}>
            {origin === 'TELEFONO' && <PhoneIcon />}
            {origin === 'WHATSAPP' && <WhatsAppIcon />}
            {origin === 'RECEPCION' && <LocalHotelIcon />}
            <Typography>Crear reserva interna ({origin})</Typography>
          </Stack>
        </DialogTitle>
        <Box component="form" onSubmit={handleCreateReservation}>
          <DialogContent sx={{ display:'flex', flexDirection:'column', gap:2 }}>
            <TextField 
              label="Nombre cliente" 
              value={clienteName} 
              onChange={e=>setClienteName(e.target.value)} 
              required 
              fullWidth
            />
            <TextField 
              label="Email cliente" 
              value={clienteEmail} 
              onChange={e=>setClienteEmail(e.target.value)} 
              type="email"
              fullWidth
            />
            <TextField 
              label="Teléfono" 
              value={clientePhone} 
              onChange={e=>setClientePhone(e.target.value)} 
              fullWidth
            />

            <FormControl fullWidth>
              <InputLabel id="sel-room">Habitación</InputLabel>
              <Select 
                labelId="sel-room" 
                value={habitacionId} 
                label="Habitación" 
                onChange={e=>{
                  setHabitacionId(e.target.value);
                  // Resetear fechas al cambiar habitación si se está usando calendario
                  if (useCalendar) {
                    const today = dayjs().add(1, 'day');
                    const tomorrow = today.add(1, 'day');
                    setRange([today, tomorrow]);
                    setFechaIn(today.format('YYYY-MM-DD'));
                    setFechaOut(tomorrow.format('YYYY-MM-DD'));
                  }
                }}
                required
              >
                {rooms.map(r=> (
                  <MenuItem key={r._id} value={r._id}>
                    {r.nombre} — {r.tipo} ({availabilityLabelForRoom(r)})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControlLabel
              control={
                <Switch 
                  checked={useCalendar} 
                  onChange={(e) => {
                    setUseCalendar(e.target.checked);
                    if (e.target.checked && habitacionId) {
                      // Inicializar calendario con fechas válidas
                      const today = dayjs().add(1, 'day');
                      const tomorrow = today.add(1, 'day');
                      setRange([today, tomorrow]);
                      setFechaIn(today.format('YYYY-MM-DD'));
                      setFechaOut(tomorrow.format('YYYY-MM-DD'));
                    } else if (!e.target.checked) {
                      // Si se desactiva el calendario, usar campos de fecha
                      const today = dayjs().add(1, 'day').format('YYYY-MM-DD');
                      const tomorrow = dayjs().add(2, 'day').format('YYYY-MM-DD');
                      setFechaIn(today);
                      setFechaOut(tomorrow);
                    }
                  }} 
                />
              }
              label="Usar calendario para seleccionar fechas"
            />

            {useCalendar ? (
              <>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <Typography variant="subtitle2">
                    Fechas seleccionadas: {fechaIn} → {fechaOut || 'Seleccione fecha check-out'}
                  </Typography>
                  <Typography variant="caption" color="textSecondary">
                    * Las fechas en rojo no están disponibles (bloqueos o reservas)
                  </Typography>
                </Box>

                <LocalizationProvider dateAdapter={AdapterDayjs}>
                  <DateCalendar
                    value={range[0]}
                    onChange={handleCalendarDayClick}
                    minDate={dayjs().add(1, 'day')} // No permitir reservas para hoy
                    shouldDisableDate={(day) => isDayUnavailable(day, habitacionId)}
                    slots={{
                      day: (props) => {
                        const unavailable = isDayUnavailable(props.day, habitacionId);
                        const inRange = isInRange(props.day, range[0], range[1]);
                        const isStartOrEndDay = isStartOrEnd(props.day, range[0], range[1]);

                        return (
                          <PickersDay
                            {...props}
                            disabled={unavailable}
                            sx={{
                              ...(unavailable && {
                                bgcolor: 'error.main',
                                color: 'white',
                                '&:hover': { bgcolor: 'error.dark' },
                                fontWeight: 'bold',
                              }),
                              ...(inRange && {
                                bgcolor: 'primary.light',
                                color: 'white',
                              }),
                              ...(isStartOrEndDay && {
                                bgcolor: 'primary.main',
                                color: 'white',
                                fontWeight: 'bold',
                              }),
                            }}
                          />
                        );
                      },
                    }}
                  />
                </LocalizationProvider>
              </>
            ) : (
              <Stack direction="row" spacing={2}>
                <TextField 
                  label="Check-in" 
                  type="date" 
                  value={fechaIn} 
                  onChange={e=>{
                    setFechaIn(e.target.value);
                    // Ajustar check-out si es necesario
                    if (fechaOut && new Date(e.target.value) >= new Date(fechaOut)) {
                      const nextDay = new Date(e.target.value);
                      nextDay.setDate(nextDay.getDate() + 1);
                      setFechaOut(nextDay.toISOString().slice(0,10));
                    }
                  }} 
                  InputLabelProps={{ shrink:true }} 
                  inputProps={{ 
                    min: isoDateOnly(new Date(Date.now()+24*60*60*1000)) 
                  }} 
                  fullWidth
                  required
                />
                <TextField 
                  label="Check-out" 
                  type="date" 
                  value={fechaOut} 
                  onChange={e=>setFechaOut(e.target.value)} 
                  InputLabelProps={{ shrink:true }} 
                  inputProps={{ min: fechaIn || isoDateOnly(new Date(Date.now()+48*60*60*1000)) }} 
                  fullWidth
                  required
                />
              </Stack>
            )}

            <Stack direction="row" spacing={2}>
              <TextField 
                label="Adultos" 
                type="number" 
                value={adultos} 
                onChange={e=>setAdultos(Math.max(1, Number(e.target.value)))} 
                inputProps={{ min: 1 }}
                fullWidth
              />
              <TextField 
                label="Niños" 
                type="number" 
                value={ninos} 
                onChange={e=>setNinos(Math.max(0, Number(e.target.value)))} 
                inputProps={{ min: 0 }}
                fullWidth
              />
              <TextField 
                disabled 
                label="Monto total" 
                type="number" 
                value={monto} 
                fullWidth
              />
            </Stack>

            <Box>
              <Typography variant="caption">
                Noches: {nights} — 
                Precio por noche: {rooms.find(r=>r._id===habitacionId)?.precioPorNoche ?? '—'} — 
                Disponibilidad: {currentAvailability}
              </Typography>
            </Box>

          </DialogContent>
          <DialogActions>
            <Button onClick={()=>{
              setOpenNew(false);
              setUseCalendar(false);
              setRange([null, null]);
            }}>Cancelar</Button>
            <Button 
              type="submit" 
              variant="contained"
              disabled={!habitacionId || !fechaIn || !fechaOut || currentAvailability <= 0}
            >
              Crear reserva
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <Snackbar open={snack.open} autoHideDuration={4000} onClose={()=>setSnack(s=>({...s,open:false}))}>
        <Alert severity={snack.severity} sx={{ width:'100%' }}>{snack.message}</Alert>
      </Snackbar>

    </Paper>
  );
}