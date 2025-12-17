import React, { useEffect, useState, useMemo } from 'react';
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
  IconButton,
  Chip,
  Tooltip,
  Grid,
  Card,
  CardContent,
  CardHeader,
  Avatar,
} from '@mui/material';

import dayjs from 'dayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DateCalendar, PickersDay } from '@mui/x-date-pickers';

import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import TodayIcon from '@mui/icons-material/Today';
import InfoIcon from '@mui/icons-material/Info';
import MeetingRoomIcon from '@mui/icons-material/MeetingRoom';
import BlockIcon from '@mui/icons-material/Block';
import WarningIcon from '@mui/icons-material/Warning';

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
  
  // Estado para calendario visual
  const [currentMonth, setCurrentMonth] = useState(dayjs());
  const [selectedDate, setSelectedDate] = useState(dayjs());

  const [form, setForm] = useState({
    idHabitacion: '',
    fechaInicio: isoDateOnly(new Date()),
    fechaFin: isoDateOnly(new Date(Date.now() + 24 * 60 * 60 * 1000)),
    tipo: 'Mantenimiento',
    motivo: '',
    blockAll: false,
    cantidadBloqueada: 1,
  });

  const [range, setRange] = useState([null, null]);

  useEffect(() => {
    setRooms(lsService.getRooms() || []);
    setBlocks(lsService.getBlocks() || []);
    const unsub = lsService.subscribe(({ key, value }) => {
      if (key === lsService.KEYS.ROOMS) setRooms(value || []);
      if (key === lsService.KEYS.BLOCKS) setBlocks(value || []);
    });
    return () => unsub();
  }, []);

  // Calcular bloqueos para cada día del mes actual
  const monthBlocks = useMemo(() => {
    const result = {};
    const startOfMonth = currentMonth.startOf('month');
    const endOfMonth = currentMonth.endOf('month');
    
    let currentDay = startOfMonth;
    while (currentDay.isBefore(endOfMonth) || currentDay.isSame(endOfMonth, 'day')) {
      const dateStr = currentDay.format('YYYY-MM-DD');
      result[dateStr] = [];
      
      blocks.forEach(block => {
        if (!block.activo) return;
        
        const blockStart = dayjs(block.fechaInicio);
        const blockEnd = dayjs(block.fechaFin);
        
        if (currentDay.isAfter(blockStart.subtract(1, 'day')) && 
            currentDay.isBefore(blockEnd.add(1, 'day'))) {
          
          const room = rooms.find(r => r._id === block.idHabitacion) || { nombre: 'Desconocida' };
          result[dateStr].push({
            roomName: room.nombre,
            roomType: room.tipo,
            blockType: block.tipo,
            motivo: block.motivo,
            blockAll: block.blockAll,
            cantidad: block.blockAll ? 'Todas' : block.cantidadBloqueada,
            totalRooms: room.cantidadDisponible || 0,
            roomId: block.idHabitacion,
            blockId: block._id,
          });
        }
      });
      
      currentDay = currentDay.add(1, 'day');
    }
    
    return result;
  }, [currentMonth, blocks, rooms]);

  // Obtener estadísticas del mes
  const monthStats = useMemo(() => {
    const stats = {
      totalDaysWithBlocks: 0,
      totalBlocks: 0,
      roomsAffected: new Set(),
      mostAffectedRoom: null,
      maxBlocksInDay: 0,
      busiestDay: null,
    };
    
    Object.entries(monthBlocks).forEach(([date, blocksForDate]) => {
      if (blocksForDate.length > 0) {
        stats.totalDaysWithBlocks++;
        stats.totalBlocks += blocksForDate.length;
        
        if (blocksForDate.length > stats.maxBlocksInDay) {
          stats.maxBlocksInDay = blocksForDate.length;
          stats.busiestDay = date;
        }
        
        blocksForDate.forEach(block => {
          stats.roomsAffected.add(block.roomId);
        });
      }
    });
    
    // Encontrar la habitación más afectada
    const roomBlockCount = {};
    Object.values(monthBlocks).forEach(blocksForDate => {
      blocksForDate.forEach(block => {
        roomBlockCount[block.roomId] = (roomBlockCount[block.roomId] || 0) + 1;
      });
    });
    
    let maxCount = 0;
    let mostAffectedId = null;
    Object.entries(roomBlockCount).forEach(([roomId, count]) => {
      if (count > maxCount) {
        maxCount = count;
        mostAffectedId = roomId;
      }
    });
    
    if (mostAffectedId) {
      const room = rooms.find(r => r._id === mostAffectedId);
      stats.mostAffectedRoom = room ? room.nombre : 'Desconocida';
    }
    
    return stats;
  }, [monthBlocks, rooms]);

  function openCreate() {
    setEditing(null);
    const today = dayjs();
    const tomorrow = today.add(1, 'day');
    
    setForm({
      idHabitacion: rooms[0]?._id || '',
      fechaInicio: today.format('YYYY-MM-DD'),
      fechaFin: tomorrow.format('YYYY-MM-DD'),
      tipo: 'Mantenimiento',
      motivo: '',
      blockAll: false,
      cantidadBloqueada: 1,
    });
    
    setRange([today, tomorrow]);
    setOpenDialog(true);
  }

  function openEdit(block) {
    setEditing(block);
    const start = dayjs(block.fechaInicio);
    const end = dayjs(block.fechaFin);
    
    setForm({
      idHabitacion: block.idHabitacion,
      fechaInicio: start.format('YYYY-MM-DD'),
      fechaFin: end.format('YYYY-MM-DD'),
      tipo: block.tipo,
      motivo: block.motivo,
      blockAll: !!block.blockAll,
      cantidadBloqueada: block.cantidadBloqueada || 0,
    });
    
    setRange([start, end]);
    setOpenDialog(true);
  }

  function handleDelete(id) {
    if (!window.confirm('¿Eliminar bloqueo?')) return;
    const next = blocks.filter(b => b._id !== id);
    setBlocks(next);
    lsService.saveBlocks(next);
  }

  function handleSubmit(e) {
    e.preventDefault();
    const room = rooms.find(r => r._id === form.idHabitacion);
    if (!room) return alert('Seleccione una habitación válida');

    // Validaciones fechas
    const today = dayjs().startOf('day');
    const startDate = dayjs(form.fechaInicio);
    const endDate = dayjs(form.fechaFin);

    if (startDate.isBefore(today, 'day')) return alert('Fecha inicio no puede ser anterior a hoy');
    if (endDate.isBefore(startDate, 'day')) return alert('Fecha fin debe ser después de fecha inicio');

    // Verificar superposición con otros bloqueos (excluyendo el actual si estamos editando)
    const overlappingBlocks = blocks.filter(b => {
      if (editing && b._id === editing._id) return false;
      if (b.idHabitacion !== form.idHabitacion) return false;
      if (!b.activo) return false;
      
      const bStart = dayjs(b.fechaInicio);
      const bEnd = dayjs(b.fechaFin);
      return (startDate.isBefore(bEnd, 'day') && endDate.isAfter(bStart, 'day'));
    });

    if (overlappingBlocks.length > 0) {
      const blockCount = overlappingBlocks.reduce((sum, b) => {
        if (b.blockAll) return sum + room.cantidadDisponible;
        return sum + (b.cantidadBloqueada || 0);
      }, 0);
      
      const available = room.cantidadDisponible - blockCount;
      const requested = form.blockAll ? room.cantidadDisponible : Number(form.cantidadBloqueada || 0);
      
      if (requested > available) {
        return alert(`No hay suficiente disponibilidad. Solo quedan ${available} unidades disponibles en esas fechas.`);
      }
    }

    const cantidad = form.blockAll ? room.cantidadDisponible : Number(form.cantidadBloqueada || 0);
    if (!form.blockAll && (cantidad <= 0 || cantidad > room.cantidadDisponible)) {
      return alert('Cantidad de bloqueo inválida');
    }

    const newBlock = {
      _id: editing ? editing._id : 'block-' + Date.now(),
      idHabitacion: form.idHabitacion,
      fechaInicio: startDate.toISOString(),
      fechaFin: endDate.toISOString(),
      tipo: form.tipo,
      motivo: form.motivo,
      activo: true,
      blockAll: !!form.blockAll,
      cantidadBloqueada: form.blockAll ? null : cantidad,
      createdAt: editing ? editing.createdAt : new Date().toISOString(),
    };

    let next;
    if (editing) next = blocks.map(b => b._id === editing._id ? newBlock : b);
    else next = [newBlock, ...blocks];

    setBlocks(next);
    lsService.saveBlocks(next);
    setOpenDialog(false);
  }

  function computeBlockedForRange(room, from, to) {
    const relevant = blocks.filter(b => 
      b.idHabitacion === room._id && 
      b.activo && 
      overlaps(from, to, b.fechaInicio, b.fechaFin)
    );
    let total = 0;
    relevant.forEach(b => {
      if (b.blockAll) total += Number(room.cantidadDisponible || 0);
      else total += Number(b.cantidadBloqueada || 0);
    });
    return Math.min(total, Number(room.cantidadDisponible || 0));
  }

  function getBlockedDates(roomId) {
    if (!roomId) return [];
    const roomBlocks = blocks.filter(b => 
      b.activo && 
      b.idHabitacion === roomId
    );
    
    const blockedDates = new Set();
    roomBlocks.forEach(block => {
      let current = dayjs(block.fechaInicio);
      const end = dayjs(block.fechaFin);
      while (current.isBefore(end, 'day') || current.isSame(end, 'day')) {
        blockedDates.add(current.format('YYYY-MM-DD'));
        current = current.add(1, 'day');
      }
    });
    return Array.from(blockedDates);
  }

  function isDayBlocked(day, roomId) {
    if (!roomId) return false;
    const blockedDates = getBlockedDates(roomId);
    return blockedDates.includes(day.format('YYYY-MM-DD'));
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

  function handleRangeSelect(day) {
    if (!form.idHabitacion) {
      alert('Por favor, seleccione una habitación primero');
      return;
    }

    if (isDayBlocked(day, form.idHabitacion)) {
      alert('Esta fecha está bloqueada. Seleccione otra fecha.');
      return;
    }

    if (!range[0] || (range[0] && range[1])) {
      setRange([day, null]);
      setForm(prev => ({
        ...prev,
        fechaInicio: day.format('YYYY-MM-DD'),
        fechaFin: '',
      }));
    } else {
      const start = range[0];
      
      if (day.isBefore(start, 'day')) {
        alert('La fecha fin debe ser posterior a la fecha inicio');
        return;
      }

      let current = start.add(1, 'day');
      const blockedDates = getBlockedDates(form.idHabitacion);
      let hasBlocked = false;
      
      while (current.isBefore(day, 'day')) {
        if (blockedDates.includes(current.format('YYYY-MM-DD'))) {
          hasBlocked = true;
          break;
        }
        current = current.add(1, 'day');
      }

      if (hasBlocked) {
        alert('Hay fechas bloqueadas dentro del rango seleccionado. Seleccione otro rango.');
        return;
      }

      if (isDayBlocked(day, form.idHabitacion)) {
        alert('La fecha fin está bloqueada. Seleccione otra fecha.');
        return;
      }

      setRange([start, day]);
      setForm(prev => ({
        ...prev,
        fechaInicio: start.format('YYYY-MM-DD'),
        fechaFin: day.format('YYYY-MM-DD'),
      }));
    }
  }

  // Funciones para navegar el calendario
  const goToPreviousMonth = () => {
    setCurrentMonth(currentMonth.subtract(1, 'month'));
  };

  const goToNextMonth = () => {
    setCurrentMonth(currentMonth.add(1, 'month'));
  };

  const goToToday = () => {
    setCurrentMonth(dayjs());
    setSelectedDate(dayjs());
  };

  // Obtener color según el tipo de bloqueo
  const getBlockTypeColor = (type) => {
    switch(type) {
      case 'Mantenimiento': return 'error';
      case 'Reparación': return 'warning';
      case 'Evento': return 'info';
      case 'Otro': return 'default';
      default: return 'primary';
    }
  };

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

      {/* Calendario visual de bloqueos */}
      <Card sx={{ mb: 4 }}>
        <CardHeader
          avatar={
            <Avatar sx={{ bgcolor: 'primary.main' }}>
              <CalendarMonthIcon />
            </Avatar>
          }
          title={
            <Stack direction="row" alignItems="center" spacing={2}>
              <Typography variant="h6">Calendario de Bloqueos</Typography>
              <Chip 
                icon={<InfoIcon />} 
                label={`${currentMonth.format('MMMM YYYY')}`}
                color="primary"
                variant="outlined"
              />
            </Stack>
          }
          subheader="Vista general de todos los bloqueos por fecha"
          action={
            <Stack direction="row" spacing={1}>
              <IconButton onClick={goToPreviousMonth} title="Mes anterior">
                <ChevronLeftIcon />
              </IconButton>
              <IconButton onClick={goToToday} title="Ir a hoy">
                <TodayIcon />
              </IconButton>
              <IconButton onClick={goToNextMonth} title="Mes siguiente">
                <ChevronRightIcon />
              </IconButton>
            </Stack>
          }
        />
        <CardContent>
          {/* Estadísticas del mes */}
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid item xs={12} sm={6} md={3}>
              <Card variant="outlined">
                <CardContent>
                  <Typography color="textSecondary" gutterBottom>
                    Días con bloqueos
                  </Typography>
                  <Typography variant="h4">
                    {monthStats.totalDaysWithBlocks}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Card variant="outlined">
                <CardContent>
                  <Typography color="textSecondary" gutterBottom>
                    Total bloqueos
                  </Typography>
                  <Typography variant="h4">
                    {monthStats.totalBlocks}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Card variant="outlined">
                <CardContent>
                  <Typography color="textSecondary" gutterBottom>
                    Habitaciones afectadas
                  </Typography>
                  <Typography variant="h4">
                    {monthStats.roomsAffected.size}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Card variant="outlined">
                <CardContent>
                  <Typography color="textSecondary" gutterBottom>
                    Día más ocupado
                  </Typography>
                  <Typography variant="h6">
                    {monthStats.busiestDay ? dayjs(monthStats.busiestDay).format('DD/MM') : 'Ninguno'}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* Calendario visual */}
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Box sx={{ 
              border: 1, 
              borderColor: 'divider', 
              borderRadius: 1,
              p: 2,
              bgcolor: 'background.paper'
            }}>
              <DateCalendar
                value={selectedDate}
                onChange={(newDate) => setSelectedDate(newDate)}
                onMonthChange={(newMonth) => setCurrentMonth(newMonth)}
                reduceAnimations
                sx={{ 
                  width: '100%',
                  '& .MuiPickersCalendarHeader-root': {
                    justifyContent: 'center',
                  },
                  '& .MuiDayCalendar-header': {
                    justifyContent: 'space-around',
                  },
                  '& .MuiDayCalendar-weekContainer': {
                    justifyContent: 'space-around',
                  },
                }}
                slots={{
                  day: (props) => {
                    const dateStr = props.day.format('YYYY-MM-DD');
                    const dayBlocks = monthBlocks[dateStr] || [];
                    const hasBlocks = dayBlocks.length > 0;
                    const isToday = props.day.isSame(dayjs(), 'day');
                    
                    return (
                      <Tooltip 
                        title={
                          hasBlocks ? (
                            <Box>
                              <Typography variant="subtitle2" gutterBottom>
                                Bloqueos para {props.day.format('DD/MM/YYYY')}
                              </Typography>
                              <Stack spacing={0.5}>
                                {dayBlocks.map((block, idx) => (
                                  <Box key={idx} sx={{ py: 0.5 }}>
                                    <Stack direction="row" spacing={0.5} alignItems="center">
                                      <MeetingRoomIcon fontSize="small" />
                                      <Typography variant="caption" fontWeight="bold">
                                        {block.roomName}
                                      </Typography>
                                      <Chip 
                                        label={block.blockType}
                                        size="small"
                                        color={getBlockTypeColor(block.blockType)}
                                      />
                                    </Stack>
                                    <Typography variant="caption" color="textSecondary">
                                      {block.blockAll ? 'Todas las unidades' : `${block.cantidad}/${block.totalRooms} unidades`}
                                    </Typography>
                                    {block.motivo && (
                                      <Typography variant="caption" display="block">
                                        Motivo: {block.motivo}
                                      </Typography>
                                    )}
                                  </Box>
                                ))}
                              </Stack>
                            </Box>
                          ) : `No hay bloqueos para ${props.day.format('DD/MM/YYYY')}`
                        }
                        arrow
                        placement="top"
                      >
                        <Box sx={{ position: 'relative', width: '100%', height: '100%' }}>
                          <PickersDay
                            {...props}
                            sx={{
                              width: '100%',
                              height: '100%',
                              ...(hasBlocks && {
                                bgcolor: 'error.light',
                                color: 'error.contrastText',
                                fontWeight: 'bold',
                                '&:hover': {
                                  bgcolor: 'error.main',
                                },
                              }),
                              ...(isToday && {
                                border: 2,
                                borderColor: 'primary.main',
                              }),
                            }}
                          />
                          {hasBlocks && (
                            <Box
                              sx={{
                                position: 'absolute',
                                top: 2,
                                right: 2,
                                bgcolor: 'error.main',
                                color: 'white',
                                borderRadius: '50%',
                                width: 20,
                                height: 20,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.75rem',
                                fontWeight: 'bold',
                              }}
                            >
                              {dayBlocks.length}
                            </Box>
                          )}
                        </Box>
                      </Tooltip>
                    );
                  },
                }}
              />
            </Box>
          </LocalizationProvider>

          {/* Leyenda */}
          <Box sx={{ mt: 3, p: 2, bgcolor: 'grey.50', borderRadius: 1 }}>
            <Typography variant="subtitle2" gutterBottom>
              Leyenda del calendario:
            </Typography>
            <Stack direction="row" spacing={2} alignItems="center">
              <Stack direction="row" spacing={1} alignItems="center">
                <Box sx={{ width: 20, height: 20, bgcolor: 'error.light', borderRadius: 1 }} />
                <Typography variant="caption">Días con bloqueos</Typography>
              </Stack>
              <Stack direction="row" spacing={1} alignItems="center">
                <Box sx={{ width: 20, height: 20, border: 2, borderColor: 'primary.main', borderRadius: 1 }} />
                <Typography variant="caption">Hoy</Typography>
              </Stack>
              <Stack direction="row" spacing={1} alignItems="center">
                <Chip label="Mantenimiento" size="small" color="error" />
                <Typography variant="caption">Tipo de bloqueo</Typography>
              </Stack>
            </Stack>
          </Box>
        </CardContent>
      </Card>

      {/* Tabla de bloqueos */}
      <TableContainer component={Paper} sx={{ mb: 3 }}>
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
                  <TableCell>
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <MeetingRoomIcon fontSize="small" color="action" />
                      <Typography>{room.nombre}</Typography>
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Chip 
                      label={`${isoDateOnly(b.fechaInicio)} → ${isoDateOnly(b.fechaFin)}`}
                      size="small"
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell>
                    <Stack spacing={0.5}>
                      <Chip 
                        label={b.tipo} 
                        size="small" 
                        color={getBlockTypeColor(b.tipo)}
                      />
                      <Typography variant="caption">{b.motivo}</Typography>
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" alignItems="center" spacing={1}>
                      {b.blockAll ? (
                        <>
                          <WarningIcon color="warning" />
                          <Typography fontWeight="bold">Todas ({room.cantidadDisponible || 0})</Typography>
                        </>
                      ) : (
                        <>
                          <BlockIcon color="action" />
                          <Typography>{b.cantidadBloqueada}</Typography>
                        </>
                      )}
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Chip 
                      label={b.activo ? 'Sí' : 'No'} 
                      color={b.activo ? 'success' : 'default'} 
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1}>
                      <Button 
                        size="small" 
                        startIcon={<EditIcon />} 
                        onClick={() => openEdit(b)}
                        variant="outlined"
                      >
                        Editar
                      </Button>
                      <Button 
                        size="small" 
                        color="error" 
                        startIcon={<DeleteIcon />} 
                        onClick={() => handleDelete(b._id)}
                        variant="outlined"
                      >
                        Eliminar
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Dialog */}
      <Dialog open={openDialog} onClose={() => setOpenDialog(false)} maxWidth="md" fullWidth>
        <DialogTitle>{editing ? 'Editar bloqueo' : 'Crear bloqueo'}</DialogTitle>
        <Box component="form" onSubmit={handleSubmit}>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <FormControl fullWidth>
              <InputLabel id="sel-room-label">Habitación</InputLabel>
              <Select
                labelId="sel-room-label"
                value={form.idHabitacion}
                label="Habitación"
                onChange={e => {
                  setForm(prev => ({ ...prev, idHabitacion: e.target.value }));
                  const today = dayjs();
                  setRange([today, today.add(1, 'day')]);
                  setForm(prev => ({
                    ...prev,
                    fechaInicio: today.format('YYYY-MM-DD'),
                    fechaFin: today.add(1, 'day').format('YYYY-MM-DD'),
                  }));
                }}
                required
              >
                {rooms.map(r => (
                  <MenuItem key={r._id} value={r._id}>
                    {r.nombre} — {r.tipo} (Tot: {r.cantidadDisponible})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Typography variant="subtitle2">
                Fechas seleccionadas: {form.fechaInicio} → {form.fechaFin || 'Seleccione fecha fin'}
              </Typography>
              <Typography variant="caption" color="textSecondary">
                * Las fechas en rojo ya están bloqueadas para esta habitación
              </Typography>
            </Box>

            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <DateCalendar
                value={range[0]}
                onChange={handleRangeSelect}
                minDate={dayjs()}
                shouldDisableDate={(day) => isDayBlocked(day, form.idHabitacion)}
                slots={{
                  day: (props) => {
                    const blocked = isDayBlocked(props.day, form.idHabitacion);
                    const inRange = isInRange(props.day, range[0], range[1]);
                    const isStartOrEndDay = isStartOrEnd(props.day, range[0], range[1]);

                    return (
                      <PickersDay
                        {...props}
                        disabled={blocked}
                        sx={{
                          ...(blocked && {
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

            <TextField 
              label="Tipo" 
              value={form.tipo} 
              onChange={e => setForm(prev => ({ ...prev, tipo: e.target.value }))}
              fullWidth
            />
            
            <TextField 
              label="Motivo" 
              value={form.motivo} 
              onChange={e => setForm(prev => ({ ...prev, motivo: e.target.value }))}
              multiline
              rows={2}
              fullWidth
            />

            <Stack direction="row" spacing={2} alignItems="center">
              <Switch 
                checked={form.blockAll} 
                onChange={e => setForm(prev => ({ ...prev, blockAll: e.target.checked }))} 
              />
              <Typography>Bloquear todas las unidades de la habitación</Typography>
            </Stack>

            {!form.blockAll && (
              <TextField 
                label="Cantidad a bloquear" 
                type="number" 
                inputProps={{ min: 1 }} 
                value={form.cantidadBloqueada} 
                onChange={e => {
                  const value = Math.max(1, Number(e.target.value));
                  const room = rooms.find(r => r._id === form.idHabitacion);
                  if (room && value > room.cantidadDisponible) {
                    alert(`La cantidad no puede exceder las ${room.cantidadDisponible} unidades disponibles`);
                    return;
                  }
                  setForm(prev => ({ ...prev, cantidadBloqueada: value }));
                }}
                helperText={`Máximo disponible: ${rooms.find(r => r._id === form.idHabitacion)?.cantidadDisponible || 0}`}
                fullWidth
              />
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenDialog(false)}>Cancelar</Button>
            <Button type="submit" variant="contained" disabled={!form.fechaFin}>
              Guardar bloqueo
            </Button>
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
                    <TableCell>
                      <Stack direction="row" alignItems="center" spacing={1}>
                        <MeetingRoomIcon fontSize="small" />
                        <Typography>{r.nombre}</Typography>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Chip 
                        label={avail} 
                        color={avail > 0 ? "success" : "error"} 
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>
                      <Chip 
                        label={blocked} 
                        color="default" 
                        variant="outlined"
                      />
                    </TableCell>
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