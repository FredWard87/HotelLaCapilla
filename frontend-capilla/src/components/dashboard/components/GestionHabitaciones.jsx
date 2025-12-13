import React, { useEffect, useState } from 'react';
import {
  Typography,
  Paper,
  Stack,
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
  Switch,
  Box,
  Select,
  MenuItem,
  FormControl,
  InputLabel
} from '@mui/material';

import MeetingRoomIcon from '@mui/icons-material/MeetingRoom';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import AttachMoneyIcon from '@mui/icons-material/AttachMoney';
import Inventory2Icon from '@mui/icons-material/Inventory2';

import { lsService } from './lsService';

const ROOM_TYPES = ['Suite', 'Doble', 'Individual', 'Triple', 'Familiar', 'Otro'];

export function GestionHabitaciones({ onRoomsChange }) {
  const [rooms, setRooms] = useState([]);
  const [openDialog, setOpenDialog] = useState(false);
  const [editing, setEditing] = useState(null);

  const emptyForm = {
    nombre: '', tipo: '', tipoOtro: '', metrosCuadrados: 0, precioPorNoche: 0, cantidadDisponible: 1,
    capacidadAdultos: 1, capacidadNinos: 0, serviciosIncluidos: [], caracteristicasEspeciales: [], imagenes: [], descripcion: '', activo: true, thumbnail: ''
  };

  const [form, setForm] = useState(emptyForm);

  // carga y suscripción
  useEffect(() => {
    let loaded = lsService.getRooms();
    if (!loaded) {
      // si no hay rooms, crea dos de ejemplo (mantén compatibilidad)
      const now = new Date().toISOString();
      loaded = [
        {
          _id: 'room-' + Date.now(),
          nombre: 'Suite Jardín',
          tipo: 'Suite',
          metrosCuadrados: 45,
          precioPorNoche: 4200.0,
          cantidadDisponible: 3,
          capacidadAdultos: 2,
          capacidadNinos: 1,
          serviciosIncluidos: ['Desayuno', 'WiFi', 'Aire acondicionado'],
          caracteristicasEspeciales: ['Vista al jardín', 'Balcón'],
          imagenes: [{ url: 'https://via.placeholder.com/400x250?text=Suite+Jardin', alt: 'Suite Jardín' }],
          fechaCreacion: now,
          activo: true,
          descripcion: 'Cómoda suite con vista al jardín, ideal para parejas.',
          precioHistorico: [],
          updatedAt: now,
          thumbnail: 'https://via.placeholder.com/120x80?text=Suite'
        },
        {
          _id: 'room-' + (Date.now() + 1),
          nombre: 'Doble Estándar',
          tipo: 'Doble',
          metrosCuadrados: 25,
          precioPorNoche: 2200.0,
          cantidadDisponible: 6,
          capacidadAdultos: 2,
          capacidadNinos: 1,
          serviciosIncluidos: ['WiFi', 'TV'],
          caracteristicasEspeciales: [],
          imagenes: [{ url: 'https://via.placeholder.com/400x250?text=Doble+Estandar', alt: 'Doble Estándar' }],
          fechaCreacion: now,
          activo: true,
          descripcion: 'Habitación doble cómoda y funcional.',
          precioHistorico: [],
          updatedAt: now,
          thumbnail: 'https://via.placeholder.com/120x80?text=Doble'
        }
      ];
      lsService.saveRooms(loaded);
    }
    setRooms(loaded);

    const unsub = lsService.subscribe(({ key, value }) => {
      if (key === lsService.KEYS.ROOMS) setRooms(value || []);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (onRoomsChange) onRoomsChange(rooms);
  }, [rooms]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setOpenDialog(true);
  }

  function openEdit(room) {
    setEditing(room);
    setForm({ ...room, tipoOtro: ROOM_TYPES.includes(room.tipo) ? '' : room.tipo });
    setOpenDialog(true);
  }

  function handleDelete(id) {
    if (!window.confirm('¿Eliminar habitación? Esta acción no se puede deshacer.')) return;
    const next = rooms.filter(r => r._id !== id);
    setRooms(next);
    lsService.saveRooms(next);
  }

  function handleToggleActive(id) {
    const next = rooms.map(r => r._id === id ? { ...r, activo: !r.activo, updatedAt: new Date().toISOString() } : r);
    setRooms(next);
    lsService.saveRooms(next);
  }

  function handleSubmitForm(e) {
    e.preventDefault();
    if (!form.nombre) return alert('Nombre requerido');

    const tipoFinal = form.tipo === 'Otro' ? (form.tipoOtro || 'Otro') : form.tipo;

    if (editing) {
      const next = rooms.map(r => r._id === editing._id ? { ...r, ...form, tipo: tipoFinal, updatedAt: new Date().toISOString() } : r);
      setRooms(next);
      lsService.saveRooms(next);
    } else {
      const newRoom = {
        ...form,
        tipo: tipoFinal,
        _id: 'room-' + Date.now(),
        fechaCreacion: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const next = [newRoom, ...rooms];
      setRooms(next);
      lsService.saveRooms(next);
    }
    setOpenDialog(false);
  }

  function handleChangeField(key, value) {
    setForm(prev => ({ ...prev, [key]: value }));
  }

  return (
    <Paper elevation={2} sx={{ p: 3 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <MeetingRoomIcon />
        <Typography variant="h6">Gestión de habitaciones</Typography>
      </Stack>

      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>Nueva habitación</Button>
      </Box>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Nombre</TableCell>
              <TableCell>Tipo</TableCell>
              <TableCell>Precio</TableCell>
              <TableCell>Cantidad</TableCell>
              <TableCell>Activo</TableCell>
              <TableCell>Acciones</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rooms.map(r => (
              <TableRow key={r._id}>
                <TableCell>
                  <Stack direction="row" spacing={2} alignItems="center">
                    <img src={r.thumbnail || (r.imagenes?.[0]?.url)} alt={r.nombre} style={{ width: 90, height: 60, objectFit: 'cover', borderRadius: 6 }} />
                    <Box>
                      <Typography sx={{ fontWeight: 700 }}>{r.nombre}</Typography>
                      <Typography variant="caption">{r.descripcion}</Typography>
                    </Box>
                  </Stack>
                </TableCell>
                <TableCell>{r.tipo}</TableCell>
                <TableCell><AttachMoneyIcon sx={{ verticalAlign: 'middle' }} /> {Number(r.precioPorNoche).toFixed(2)}</TableCell>
                <TableCell><Inventory2Icon sx={{ verticalAlign: 'middle' }} /> {r.cantidadDisponible}</TableCell>
                <TableCell>
                  <Switch checked={!!r.activo} onChange={() => handleToggleActive(r._id)} />
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={1}>
                    <Button size="small" startIcon={<EditIcon />} onClick={() => openEdit(r)}>Editar</Button>
                    <Button size="small" color="error" startIcon={<DeleteIcon />} onClick={() => handleDelete(r._id)}>Eliminar</Button>
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={openDialog} onClose={() => setOpenDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editing ? 'Editar habitación' : 'Crear habitación'}</DialogTitle>
        <Box component="form" onSubmit={handleSubmitForm}>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <TextField label="Nombre" value={form.nombre} onChange={e => handleChangeField('nombre', e.target.value)} required />
            <FormControl fullWidth>
              <InputLabel id="tipo-label">Tipo</InputLabel>
              <Select labelId="tipo-label" value={form.tipo || ''} label="Tipo" onChange={e => handleChangeField('tipo', e.target.value)}>
                {ROOM_TYPES.map(t => <MenuItem key={t} value={t}>{t}</MenuItem>)}
              </Select>
            </FormControl>
            {form.tipo === 'Otro' && (
              <TextField label="Tipo personalizado" value={form.tipoOtro} onChange={e => handleChangeField('tipoOtro', e.target.value)} />
            )}
            <TextField label="Descripción" value={form.descripcion} onChange={e => handleChangeField('descripcion', e.target.value)} multiline rows={2} />
            <TextField label="Precio por noche" type="number" value={form.precioPorNoche} onChange={e => handleChangeField('precioPorNoche', Number(e.target.value))} />
            <TextField label="Cantidad disponible" type="number" inputProps={{ min: 0 }} value={form.cantidadDisponible} onChange={e => handleChangeField('cantidadDisponible', Math.max(0, Number(e.target.value)))} />
            <TextField label="Thumbnail URL" value={form.thumbnail} onChange={e => handleChangeField('thumbnail', e.target.value)} />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenDialog(false)}>Cancelar</Button>
            <Button type="submit" variant="contained">Guardar</Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Paper>
  );
}
