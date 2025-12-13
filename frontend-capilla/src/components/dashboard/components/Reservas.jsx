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
} from '@mui/material';

import PhoneIcon from '@mui/icons-material/Phone';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import LocalHotelIcon from '@mui/icons-material/LocalHotel';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';

import { lsService } from './lsService';

function isoDateOnly(dt) { return new Date(dt).toISOString().slice(0,10); }
function toISOStart(dateStr){ return new Date(dateStr+'T00:00:00').toISOString(); }
function toISOEnd(dateStr){ const d = new Date(dateStr+'T00:00:00'); d.setDate(d.getDate()+1); return d.toISOString(); }
function overlaps(aStart, aEnd, bStart, bEnd){ return (new Date(aStart) < new Date(bEnd)) && (new Date(aEnd) > new Date(bStart)); }

function computeAvailabilityForRange(room, reservas, blocks, fromISO, toISO){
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
  const [origin, setOrigin] = useState('RECEPCION'); // RECEPCION | TELEFONO | WHATSAPP
  const [clienteName, setClienteName] = useState('');
  const [clienteEmail, setClienteEmail] = useState('');
  const [clientePhone, setClientePhone] = useState('');
  const [habitacionId, setHabitacionId] = useState('');
  const [fechaIn, setFechaIn] = useState(isoDateOnly(new Date(Date.now()+24*60*60*1000)));
  const [fechaOut, setFechaOut] = useState(isoDateOnly(new Date(Date.now()+2*24*60*60*1000)));
  const [adultos, setAdultos] = useState(2);
  const [ninos, setNinos] = useState(0);
  const [monto, setMonto] = useState(0);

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

  // compute noches entre fechas (fechaIn inclusive, fechaOut exclusive)
  const nights = useMemo(() => {
    const a = new Date(fechaIn);
    const b = new Date(fechaOut);
    const diff = Math.max(0, Math.ceil((b - a) / (1000*60*60*24)));
    return diff;
  }, [fechaIn, fechaOut]);

  // update monto cada vez que cambia habitación o noches
  useEffect(() => {
    const room = rooms.find(r => r._id === habitacionId);
    if (room) {
      setMonto(Number((room.precioPorNoche || 0) * nights));
    } else {
      setMonto(0);
    }
  }, [habitacionId, nights, rooms]);

  // recalcula disponibilidad para mostrar al agente en el modal
  function checkAvailability(hId, from, to){
    const room = rooms.find(rr=> rr._id === hId);
    if (!room) return 0;
    return computeAvailabilityForRange(room, reservas, blocks, toISOStart(from), toISOEnd(to));
  }

  function handleCreateReservation(e){
    e.preventDefault();
    if (!habitacionId) return setSnack({ open:true, severity:'error', message:'Seleccione habitación' });
    if (new Date(fechaOut) <= new Date(fechaIn)) return setSnack({ open:true, severity:'error', message:'Fecha check-out debe ser después de check-in' });

    const avail = checkAvailability(habitacionId, fechaIn, fechaOut);
    if (avail <= 0){
      return setSnack({ open:true, severity:'error', message:'No hay disponibilidad para el rango seleccionado (previene sobreventa).' });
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
    // re-check availability using updatedReservas to avoid race
    const postAvail = computeAvailabilityForRange(rooms.find(r=> r._id===habitacionId), updatedReservas, blocks, toISOStart(fechaIn), toISOEnd(fechaOut));
    if (postAvail < 0) {
      return setSnack({ open:true, severity:'error', message:'Error: sobreventa detectada en el momento de crear la reserva.' });
    }

    setReservas(updatedReservas);
    lsService.saveReservas(updatedReservas);
    setSnack({ open:true, severity:'success', message:'Reserva creada correctamente' });
    setOpenNew(false);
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
      const avail = computeAvailabilityForRange(r, reservas, blocks, toISOStart(fechaIn), toISOEnd(fechaOut));
      return `Disp: ${avail}`;
    } catch {
      return `Tot: ${r.cantidadDisponible}`;
    }
  }

  const today = isoDateOnly(new Date());

  return (
    <Paper elevation={2} sx={{ p:3 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb:2 }}>
        <LocalHotelIcon />
        <Typography variant="h6">Panel para personal — Reservas internas</Typography>
      </Stack>

      <Typography sx={{ mb:2 }}>Registrar reservas realizadas por teléfono, WhatsApp o recepción. El sistema revisa disponibilidad antes de confirmar para evitar sobreventa.</Typography>

      <Box sx={{ display:'flex', gap:2, mb:2 }}>
        <Button startIcon={<PhoneIcon />} variant="contained" onClick={()=>{ setOrigin('TELEFONO'); setOpenNew(true); }}>Reservar (Teléfono)</Button>
        <Button startIcon={<WhatsAppIcon />} variant="contained" onClick={()=>{ setOrigin('WHATSAPP'); setOpenNew(true); }}>Reservar (WhatsApp)</Button>
        <Button startIcon={<LocalHotelIcon />} variant="contained" onClick={()=>{ setOrigin('RECEPCION'); setOpenNew(true); }}>Reservar (Recepción)</Button>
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
      <Dialog open={openNew} onClose={()=>setOpenNew(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Crear reserva interna ({origin})</DialogTitle>
        <Box component="form" onSubmit={handleCreateReservation}>
          <DialogContent sx={{ display:'flex', flexDirection:'column', gap:2 }}>
            <TextField label="Nombre cliente" value={clienteName} onChange={e=>setClienteName(e.target.value)} required />
            <TextField label="Email cliente" value={clienteEmail} onChange={e=>setClienteEmail(e.target.value)} />
            <TextField label="Teléfono" value={clientePhone} onChange={e=>setClientePhone(e.target.value)} />

            <FormControl fullWidth>
              <InputLabel id="sel-room">Habitación</InputLabel>
              <Select labelId="sel-room" value={habitacionId} label="Habitación" onChange={e=>setHabitacionId(e.target.value)}>
                {rooms.map(r=> <MenuItem key={r._id} value={r._id}>{r.nombre} — {r.tipo} ({availabilityLabelForRoom(r)})</MenuItem>)}
              </Select>
            </FormControl>

            <Stack direction="row" spacing={2}>
              <TextField label="Check-in" type="date" value={fechaIn} onChange={e=>setFechaIn(e.target.value)} InputLabelProps={{ shrink:true }} inputProps={{ min: today }} />
              <TextField label="Check-out" type="date" value={fechaOut} onChange={e=>setFechaOut(e.target.value)} InputLabelProps={{ shrink:true }} inputProps={{ min: (new Date(fechaIn).toISOString().slice(0,10)) }} />
            </Stack>

            <Stack direction="row" spacing={2}>
              <TextField label="Adultos" type="number" value={adultos} onChange={e=>setAdultos(e.target.value)} />
              <TextField label="Niños" type="number" value={ninos} onChange={e=>setNinos(e.target.value)} />
              <TextField disabled label="Monto total" type="number" value={monto} onChange={e=>setMonto(e.target.value)} />
            </Stack>

            <Box>
              <Typography variant="caption">Noches: {nights} — Precio por noche: {rooms.find(r=>r._id===habitacionId)?.precioPorNoche ?? '—'} — Disponibilidad: {habitacionId ? checkAvailability(habitacionId, fechaIn, fechaOut) : '—'}</Typography>
            </Box>

          </DialogContent>
          <DialogActions>
            <Button onClick={()=>setOpenNew(false)}>Cancelar</Button>
            <Button type="submit" variant="contained">Crear reserva</Button>
          </DialogActions>
        </Box>
      </Dialog>

      <Snackbar open={snack.open} autoHideDuration={4000} onClose={()=>setSnack(s=>({...s,open:false}))}>
        <Alert severity={snack.severity} sx={{ width:'100%' }}>{snack.message}</Alert>
      </Snackbar>

    </Paper>
  );
}
