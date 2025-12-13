import { useState } from 'react';
import {
    Typography,
    Box,
    Paper,
    TextField,
    Button,
} from '@mui/material';

import MOCK_USERS from "./mockUsers"

export function LoginForm({ onLogin }) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    function handleSubmit(e) {
        e.preventDefault();
        const found = MOCK_USERS.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
        if (!found) return alert('Credenciales incorrectas. Usa admin@lacapillahotel.com o employee@lacapillahotel.com con contraseña 1234');
        onLogin({ email: found.email, role: found.role, name: found.name });
    }

    return (
        <Paper elevation={3} sx={{ p: 4, width: 380 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>Iniciar sesión</Typography>
            <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <TextField label="Email" variant="outlined" value={email} onChange={e => setEmail(e.target.value)} required />
                <TextField label="Contraseña" variant="outlined" type="password" value={password} onChange={e => setPassword(e.target.value)} required />
                <Button type="submit" variant="contained" color="primary">Entrar</Button>
                <Typography variant="caption">Usuarios de prueba: admin@lacapillahotel.com / employee@lacapillahotel.com — contraseña: 1234</Typography>
            </Box>
        </Paper>
    );
}