import React, { useEffect, useState } from 'react';
import {
  Paper,
  Typography,
  Stack,
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Switch,
} from '@mui/material';

import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';

import { lsService } from './lsService';

function isoDateOnly(str) {
  if (!str) return '';
  return new Date(str).toISOString().slice(0, 10);
}

function overlaps(aStart, aEnd, bStart, bEnd) {
  if (!aStart || !aEnd || !bStart || !bEnd) return false;
  return (new Date(aStart) < new Date(bEnd)) && (new Date(aEnd) > new Date(bStart));
}

export function ControlDisponibilidad() {
  const [rooms, setRooms] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [openDialog, setOpenDialog] = useState(false);
  const [editing, setEditing] = useState(null);

  const [form, setForm] = useState({
    idHabitacion: '',
    fechaInicio: isoDateOnly(new Date()),
    fechaFin: isoDateOnly(new Date(Date.now() + 24 * 60 * 60 * 1000)),
    tipo: 'Mantenimiento',
    motivo: '',
    blockAll: false,
    cantidadBloqueada: 1,
  });

  useEffect(() => {
    setRooms(lsService.getRooms() || []);
    setBlocks(lsService.getBlocks() || []);
    const unsub = lsService.subscribe(({ key, value }) => {
      if (key === lsService.KEYS.ROOMS) setRooms(value || []);
      if (key === lsService.KEYS.BLOCKS) setBlocks(value || []);
    });
    return () => unsub();
  }, []);

  function openCreate() {
    setEditing(null);
    setForm({
      idHabitacion: rooms[0]?._id || '',
      fechaInicio: isoDateOnly(new Date()),
      fechaFin: isoDateOnly(new Date(Date.now() + 24 * 60 * 60 * 1000)),
      tipo: 'Mantenimiento',
      motivo: '',
      blockAll: false,
      cantidadBloqueada: 1,
    });
    setOpenDialog(true);
  }

  function openEdit(block) {
    setEditing(block);
    setForm({
      idHabitacion: block.idHabitacion,
      fechaInicio: isoDateOnly(block.fechaInicio),
      fechaFin: isoDateOnly(block.fechaFin),
      tipo: block.tipo,
      motivo: block.motivo,
      blockAll: !!block.blockAll,
      cantidadBloqueada: block.cantidadBloqueada || 0,
    });
    setOpenDialog(true);
  }

  function handleDelete(id) {
    if (!window.confirm('Eliminar bloqueo?')) return;
    const next = blocks.filter(b => b._id !== id);
    setBlocks(next);
    lsService.saveBlocks(next);
  }

  function handleSubmit(e) {
    e.preventDefault();
    const room = rooms.find(r => r._id === form.idHabitacion);
    if (!room) return alert('Seleccione una habitación válida');

    // validaciones fechas
    const today = isoDateOnly(new Date());
    if (new Date(form.fechaInicio) < new Date(today)) return alert('Fecha inicio no puede ser anterior a hoy');
    if (new Date(form.fechaFin) <= new Date(form.fechaInicio)) return alert('Fecha fin debe ser después de fecha inicio');

    const cantidad = form.blockAll ? room.cantidadDisponible : Number(form.cantidadBloqueada || 0);
    if (!form.blockAll && (cantidad <= 0 || cantidad > room.cantidadDisponible)) return alert('Cantidad de bloqueo inválida');

    const newBlock = {
      _id: editing ? editing._id : 'block-' + Date.now(),
      idHabitacion: form.idHabitacion,
      fechaInicio: new Date(form.fechaInicio).toISOString(),
      fechaFin: new Date(form.fechaFin).toISOString(),
      tipo: form.tipo,
      motivo: form.motivo,
      activo: true,
      blockAll: !!form.blockAll,
      cantidadBloqueada: form.blockAll ? null : cantidad,
      createdAt: editing ? (editing.createdAt) : new Date().toISOString(),
    };

    let next;
    if (editing) next = blocks.map(b => b._id === editing._id ? newBlock : b);
    else next = [newBlock, ...blocks];

    setBlocks(next);
    lsService.saveBlocks(next);
    setOpenDialog(false);
  }

  function computeBlockedForRange(room, from, to) {
    const relevant = blocks.filter(b => b.idHabitacion === room._id && b.activo && overlaps(from, to, b.fechaInicio, b.fechaFin));
    let total = 0;
    relevant.forEach(b => {
      if (b.blockAll) total += Number(room.cantidadDisponible || 0);
      else total += Number(b.cantidadBloqueada || 0);
    });
    return Math.min(total, Number(room.cantidadDisponible || 0));
  }

  // disponibilidad para rango (util para mostrar en selects en otros componentes si se necesita)
  function computeAvailabilityForRange(room, fromISO, toISO) {
    // reusar computeBlockedForRange (sin reservas aquí; reservas se manejan en componente Reservas)
    const blocked = computeBlockedForRange(room, fromISO, toISO);
    return Math.max(0, Number(room.cantidadDisponible || 0) - blocked);
  }

  const today = isoDateOnly(new Date());

  return (
    <Paper elevation={2} sx={{ p: 3 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <CalendarMonthIcon />
        <Typography variant="h6">Control de disponibilidad</Typography>
      </Stack>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
        <Typography>Los bloqueos pueden afectar una cantidad específica o bloquear todas las unidades de un tipo.</Typography>
        <Button startIcon={<AddIcon />} variant="contained" onClick={openCreate}>Crear bloqueo</Button>
      </Box>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Habitación</TableCell>
              <TableCell>Rango</TableCell>
              <TableCell>Tipo / Motivo</TableCell>
              <TableCell>Cantidad bloqueada</TableCell>
              <TableCell>Activo</TableCell>
              <TableCell>Acciones</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {blocks.map(b => {
              const room = rooms.find(r => r._id === b.idHabitacion) || { nombre: '—', cantidadDisponible: 0 };
              return (
                <TableRow key={b._id}>
                  <TableCell>{room.nombre}</TableCell>
                  <TableCell>{isoDateOnly(b.fechaInicio)} → {isoDateOnly(b.fechaFin)}</TableCell>
                  <TableCell>{b.tipo} / {b.motivo}</TableCell>
                  <TableCell>{b.blockAll ? `Todas (${room.cantidadDisponible || 0})` : b.cantidadBloqueada}</TableCell>
                  <TableCell>{b.activo ? 'Sí' : 'No'}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1}>
                      <Button size="small" startIcon={<EditIcon />} onClick={() => openEdit(b)}>Editar</Button>
                      <Button size="small" color="error" startIcon={<DeleteIcon />} onClick={() => handleDelete(b._id)}>Eliminar</Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Dialog */}
      <Dialog open={openDialog} onClose={() => setOpenDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editing ? 'Editar bloqueo' : 'Crear bloqueo'}</DialogTitle>
        <Box component="form" onSubmit={handleSubmit}>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <FormControl fullWidth>
              <InputLabel id="sel-room-label">Habitación</InputLabel>
              <Select
                labelId="sel-room-label"
                value={form.idHabitacion}
                label="Habitación"
                onChange={e => setForm(prev => ({ ...prev, idHabitacion: e.target.value }))}
                required
              >
                {rooms.map(r => (
                  <MenuItem key={r._id} value={r._id}>{r.nombre} — {r.tipo} (Tot: {r.cantidadDisponible})</MenuItem>
                ))}
              </Select>
            </FormControl>

            <Stack direction="row" spacing={2}>
              <TextField label="Fecha inicio" type="date" value={form.fechaInicio} onChange={e => setForm(prev => ({ ...prev, fechaInicio: e.target.value }))} InputLabelProps={{ shrink: true }} inputProps={{ min: today }} />
              <TextField label="Fecha fin" type="date" value={form.fechaFin} onChange={e => setForm(prev => ({ ...prev, fechaFin: e.target.value }))} InputLabelProps={{ shrink: true }} inputProps={{ min: form.fechaInicio || today }} />
            </Stack>

            <TextField label="Tipo" value={form.tipo} onChange={e => setForm(prev => ({ ...prev, tipo: e.target.value }))} />
            <TextField label="Motivo" value={form.motivo} onChange={e => setForm(prev => ({ ...prev, motivo: e.target.value }))} />

            <Stack direction="row" spacing={2} alignItems="center">
              <Switch checked={form.blockAll} onChange={e => setForm(prev => ({ ...prev, blockAll: e.target.checked }))} />
              <Typography>Bloquear todas las unidades de la habitación</Typography>
            </Stack>

            {!form.blockAll && (
              <TextField label="Cantidad a bloquear" type="number" inputProps={{ min: 1 }} value={form.cantidadBloqueada} onChange={e => setForm(prev => ({ ...prev, cantidadBloqueada: Math.max(0, Number(e.target.value)) }))} />
            )}

          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenDialog(false)}>Cancelar</Button>
            <Button type="submit" variant="contained">Guardar bloqueo</Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Muestra disponibilidad por habitación para hoy */}
      <Box sx={{ mt: 3 }}>
        <Typography variant="subtitle1" sx={{ mb: 1 }}>Disponibilidad (hoy)</Typography>
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Habitación</TableCell>
                <TableCell>Disponibles</TableCell>
                <TableCell>Bloqueadas (hoy)</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rooms.map(r => {
                const from = isoDateOnly(new Date());
                const to = isoDateOnly(new Date(Date.now() + 24 * 60 * 60 * 1000));
                const blocked = computeBlockedForRange(r, from, to);
                const avail = Math.max(0, Number(r.cantidadDisponible || 0) - blocked);
                return (
                  <TableRow key={r._id}>
                    <TableCell>{r.nombre}</TableCell>
                    <TableCell>{avail}</TableCell>
                    <TableCell>{blocked}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>
    </Paper>
  );
}
