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
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Divider,
  IconButton,
  Chip,
} from '@mui/material';

import ManageAccountsIcon from '@mui/icons-material/ManageAccounts';
import EditIcon from '@mui/icons-material/Edit';
import NoteAddIcon from '@mui/icons-material/NoteAdd';
import VisibilityIcon from '@mui/icons-material/Visibility';
import CancelIcon from '@mui/icons-material/Cancel';
import SaveIcon from '@mui/icons-material/Save';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';

import { lsService } from './lsService';

function sampleClientes() {
  return [
    { _id: 'cli-1', nombre: 'María Pérez', email: 'maria@example.com', telefono: '+5215512345678' },
    { _id: 'cli-2', nombre: 'Juan López', email: 'juan@example.com', telefono: '+5215523456789' },
  ];
}

function ensureSampleReservas() {
  const exists = lsService.getReservas();
  if (exists) return exists;
  const rooms = lsService.getRooms() || [];
  const clientes = lsService.getClientes() || sampleClientes();
  if (!lsService.getClientes()) lsService.saveClientes(clientes);

  const now = new Date();
  const r1 = {
    _id: 'res-' + Date.now(),
    idCliente: clientes[0]._id,
    idHabitacion: rooms[0]?._id || null,
    fechaCheckIn: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7).toISOString(),
    fechaCheckOut: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 10).toISOString(),
    huespedes: { adultos: 2, ninos: 0 },
    serviciosAdicionales: [],
    montoTotal: rooms[0]?rooms[0].precioPorNoche * 3 : 0,
    estado: 'Confirmada',
    fechaCreacion: new Date().toISOString(),
    notas: [{ autor: 'system', texto: 'Reserva inicial mock', createdAt: new Date().toISOString() }],
    pagos: [{ metodo: 'Tarjeta', monto: rooms[0]?rooms[0].precioPorNoche * 3 : 0, fecha: new Date().toISOString(), transactionId: null }]
  };

  const r2 = {
    _id: 'res-' + (Date.now()+1),
    idCliente: clientes[1]._id,
    idHabitacion: rooms[1]?._id || null,
    fechaCheckIn: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2).toISOString(),
    fechaCheckOut: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 4).toISOString(),
    huespedes: { adultos: 1, ninos: 0 },
    serviciosAdicionales: [],
    montoTotal: rooms[1]?rooms[1].precioPorNoche * 2 : 0,
    estado: 'Pendiente',
    fechaCreacion: new Date().toISOString(),
    notas: [],
    pagos: []
  };

  const arr = [r1, r2];
  lsService.saveReservas(arr);
  return arr;
}

export function AdministracionReservas() {
  const [rooms, setRooms] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [reservas, setReservas] = useState([]);

  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [editingDialogOpen, setEditingDialogOpen] = useState(false);
  const [notesDialogOpen, setNotesDialogOpen] = useState(false);

  const [selected, setSelected] = useState(null); // reserva seleccionada
  const [editForm, setEditForm] = useState(null);
  const [noteText, setNoteText] = useState('');

  useEffect(() => {
    setRooms(lsService.getRooms() || []);
    const cl = lsService.getClientes() || [];
    if (!cl.length) {
      const s = sampleClientes();
      lsService.saveClientes(s);
      setClientes(s);
    } else setClientes(cl);

    const rs = ensureSampleReservas();
    setReservas(rs || []);

    const unsub = lsService.subscribe(({ key, value }) => {
      if (key === lsService.KEYS.ROOMS) setRooms(value || []);
      if (key === lsService.KEYS.CLIENTES) setClientes(value || []);
      if (key === lsService.KEYS.RESERVAS) setReservas(value || []);
    });
    return () => unsub();
  }, []);

  function persist(reservasNext) {
    setReservas(reservasNext);
    lsService.saveReservas(reservasNext);
  }

  function openView(res) {
    setSelected(res);
    setViewDialogOpen(true);
  }

  function openEdit(res) {
    setSelected(res);
    setEditForm({ ...res, fechaCheckIn: res.fechaCheckIn.slice(0,10), fechaCheckOut: res.fechaCheckOut.slice(0,10) });
    setEditingDialogOpen(true);
  }

  function handleSaveEdit() {
    if (!editForm) return;
    // validación básica de fechas
    if (new Date(editForm.fechaCheckOut) <= new Date(editForm.fechaCheckIn)) return alert('Fecha check-out debe ser después de check-in');
    const next = reservas.map(r => r._id === editForm._id ? { ...r, ...editForm, fechaCheckIn: new Date(editForm.fechaCheckIn).toISOString(), fechaCheckOut: new Date(editForm.fechaCheckOut).toISOString(), updatedAt: new Date().toISOString() } : r);
    persist(next);
    setEditingDialogOpen(false);
  }

  function handleCancelReserva(res) {
    if (!window.confirm('¿Estás seguro de cancelar esta reserva?')) return;
    const next = reservas.map(r => r._id === res._id ? { ...r, estado: 'Cancelada', updatedAt: new Date().toISOString(), historialEstado: [...(r.historialEstado||[]), { estado: 'Cancelada', fecha: new Date().toISOString(), por: 'system' }] } : r);
    persist(next);
  }

  function handleConfirmReserva(res) {
    if (!window.confirm('Confirmar reserva?')) return;
    const next = reservas.map(r => r._id === res._id ? { ...r, estado: 'Confirmada', updatedAt: new Date().toISOString(), historialEstado: [...(r.historialEstado||[]), { estado: 'Confirmada', fecha: new Date().toISOString(), por: 'system' }] } : r);
    persist(next);
  }

  function handleAddNote() {
    if (!noteText.trim()) return alert('Escribe una nota');
    const next = reservas.map(r => r._id === selected._id ? { ...r, notas: [...(r.notas||[]), { autor: 'admin', texto: noteText.trim(), createdAt: new Date().toISOString() }], updatedAt: new Date().toISOString() } : r);
    persist(next);
    setNoteText('');
    setNotesDialogOpen(false);
  }

  function getRoomName(id) {
    return rooms.find(r => r._id === id)?.nombre || '—';
  }

  function getCliente(id) {
    return clientes.find(c => c._id === id) || { nombre: '—', email: '—', telefono: '—' };
  }

  function chipColorForEstado(estado) {
    if (!estado) return 'default';
    if (estado === 'Cancelada') return 'error';
    if (estado === 'Confirmada') return 'success';
    if (estado === 'Check-in') return 'primary';
    return 'warning';
  }

  return (
    <Paper elevation={2} sx={{ p: 3 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <ManageAccountsIcon />
        <Typography variant="h6">Administración de reservas</Typography>
      </Stack>

      <Typography variant="body2" sx={{ mb: 2 }}>Ver, editar, cancelar y agregar notas a reservas. Detalle muestra cliente, habitación, fechas y pagos.</Typography>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>ID</TableCell>
              <TableCell>Cliente</TableCell>
              <TableCell>Habitación</TableCell>
              <TableCell>Fechas</TableCell>
              <TableCell>Monto</TableCell>
              <TableCell>Estado</TableCell>
              <TableCell>Acciones</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {reservas.map(r => (
              <TableRow key={r._id}>
                <TableCell>{r._id}</TableCell>
                <TableCell>{getCliente(r.idCliente).nombre}</TableCell>
                <TableCell>{getRoomName(r.idHabitacion)}</TableCell>
                <TableCell>{r.fechaCheckIn.slice(0,10)} → {r.fechaCheckOut.slice(0,10)}</TableCell>
                <TableCell>{Number(r.montoTotal || 0).toFixed(2)}</TableCell>
                <TableCell><Chip label={r.estado} color={chipColorForEstado(r.estado)} /></TableCell>
                <TableCell>
                  <Stack direction="row" spacing={1}>
                    <IconButton size="small" onClick={() => openView(r)} title="Ver detalle"><VisibilityIcon /></IconButton>
                    <IconButton size="small" onClick={() => openEdit(r)} title="Editar"><EditIcon /></IconButton>
                    <IconButton size="small" onClick={() => { setSelected(r); setNotesDialogOpen(true); }} title="Agregar nota"><NoteAddIcon /></IconButton>
                    {r.estado !== 'Cancelada' && (
                      <IconButton size="small" onClick={() => handleCancelReserva(r)} title="Cancelar"><CancelIcon /></IconButton>
                    )}
                    {r.estado !== 'Confirmada' && r.estado !== 'Cancelada' && (
                      <IconButton size="small" color="success" onClick={() => handleConfirmReserva(r)} title="Confirmar"><CheckCircleIcon /></IconButton>
                    )}
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* View dialog */}
      <Dialog open={viewDialogOpen} onClose={() => setViewDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Detalle de reserva</DialogTitle>
        <DialogContent dividers>
          {selected && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box>
                <Typography variant="subtitle2">Cliente</Typography>
                <Typography>{getCliente(selected.idCliente).nombre} — {getCliente(selected.idCliente).email} — {getCliente(selected.idCliente).telefono}</Typography>
              </Box>

              <Divider />

              <Box>
                <Typography variant="subtitle2">Habitación</Typography>
                <Typography>{getRoomName(selected.idHabitacion)}</Typography>
              </Box>

              <Divider />

              <Box>
                <Typography variant="subtitle2">Fechas</Typography>
                <Typography>{selected.fechaCheckIn.slice(0,10)} → {selected.fechaCheckOut.slice(0,10)}</Typography>
              </Box>

              <Divider />

              <Box>
                <Typography variant="subtitle2">Pagos</Typography>
                {selected.pagos?.length ? selected.pagos.map((p,i) => (
                  <Typography key={i}>• {p.metodo} — {Number(p.monto).toFixed(2)} — {p.fecha ? p.fecha.slice(0,10) : ''}</Typography>
                )) : <Typography variant="caption">Sin pagos registrados</Typography>}
              </Box>

              <Divider />

              <Box>
                <Typography variant="subtitle2">Notas</Typography>
                {selected.notas?.length ? selected.notas.map((n,i) => (
                  <Box key={i} sx={{ mb: 1 }}>
                    <Typography variant="caption">{n.autor} — {n.createdAt.slice(0,10)}</Typography>
                    <Typography>{n.texto}</Typography>
                  </Box>
                )) : <Typography variant="caption">Sin notas</Typography>}
              </Box>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewDialogOpen(false)}>Cerrar</Button>
        </DialogActions>
      </Dialog>

      {/* Edit dialog */}
      <Dialog open={editingDialogOpen} onClose={() => setEditingDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Editar reserva</DialogTitle>
        <DialogContent>
          {editForm && (
            <Box component="form" sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
              <FormControl fullWidth>
                <InputLabel id="sel-cliente">Cliente</InputLabel>
                <Select labelId="sel-cliente" value={editForm.idCliente} label="Cliente" onChange={e => setEditForm(prev => ({ ...prev, idCliente: e.target.value }))}>
                  {clientes.map(c => <MenuItem key={c._id} value={c._id}>{c.nombre} — {c.email}</MenuItem>)}
                </Select>
              </FormControl>

              <FormControl fullWidth>
                <InputLabel id="sel-room-edit">Habitación</InputLabel>
                <Select labelId="sel-room-edit" value={editForm.idHabitacion} label="Habitación" onChange={e => setEditForm(prev => ({ ...prev, idHabitacion: e.target.value }))}>
                  {rooms.map(r => <MenuItem key={r._id} value={r._id}>{r.nombre}</MenuItem>)}
                </Select>
              </FormControl>

              <Stack direction="row" spacing={2}>
                <TextField label="Check-in" type="date" value={editForm.fechaCheckIn} onChange={e => setEditForm(prev => ({ ...prev, fechaCheckIn: e.target.value }))} InputLabelProps={{ shrink: true }} />
                <TextField label="Check-out" type="date" value={editForm.fechaCheckOut} onChange={e => setEditForm(prev => ({ ...prev, fechaCheckOut: e.target.value }))} InputLabelProps={{ shrink: true }} />
              </Stack>

              <TextField label="Monto total" type="number" value={editForm.montoTotal} onChange={e => setEditForm(prev => ({ ...prev, montoTotal: Number(e.target.value) }))} />

              <FormControl fullWidth>
                <InputLabel id="sel-estado">Estado</InputLabel>
                <Select labelId="sel-estado" value={editForm.estado} label="Estado" onChange={e => setEditForm(prev => ({ ...prev, estado: e.target.value }))}>
                  <MenuItem value="Pendiente">Pendiente</MenuItem>
                  <MenuItem value="Confirmada">Confirmada</MenuItem>
                  <MenuItem value="Check-in">Check-in</MenuItem>
                  <MenuItem value="Completada">Completada</MenuItem>
                  <MenuItem value="Cancelada">Cancelada</MenuItem>
                </Select>
              </FormControl>

              <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                <Button onClick={() => setEditingDialogOpen(false)}>Cancelar</Button>
                <Button variant="contained" startIcon={<SaveIcon />} onClick={handleSaveEdit}>Guardar</Button>
              </Box>
            </Box>
          )}
        </DialogContent>
      </Dialog>

      {/* Notes dialog */}
      <Dialog open={notesDialogOpen} onClose={() => setNotesDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Agregar nota</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth multiline minRows={3} label="Nota" value={noteText} onChange={e => setNoteText(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNotesDialogOpen(false)}>Cancelar</Button>
          <Button variant="contained" startIcon={<NoteAddIcon />} onClick={handleAddNote}>Agregar</Button>
        </DialogActions>
      </Dialog>

    </Paper>
  );
}
