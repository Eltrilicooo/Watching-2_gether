const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

// Servir los archivos estáticos de la carpeta "public"
app.use(express.static(path.join(__dirname, 'public')));

// Guardamos el estado de cada sala en memoria
// Estructura: { roomId: { videoId, time, isPlaying, lastUpdated } }
const rooms = {};

io.on('connection', (socket) => {
  console.log('Usuario conectado:', socket.id);

  // Unirse a una sala
  socket.on('join-room', (roomId) => {
    socket.join(roomId);
    socket.roomId = roomId;

    // Si la sala ya existe, le enviamos el estado actual al recién llegado
    if (rooms[roomId]) {
      const state = rooms[roomId];
      // Calculamos el tiempo estimado si el vídeo estaba reproduciéndose
      let currentTime = state.time;
      if (state.isPlaying) {
        currentTime += (Date.now() - state.lastUpdated) / 1000;
      }
      socket.emit('sync-state', {
        videoId: state.videoId,
        time: currentTime,
        isPlaying: state.isPlaying
      });
    } else {
      rooms[roomId] = {
        videoId: 'PLOPygVcaVE', // Vídeo por defecto
        time: 0,
        isPlaying: false,
        lastUpdated: Date.now()
      };
    }

    // Avisar del número de personas en la sala
    const clients = io.sockets.adapter.rooms.get(roomId)?.size || 0;
    io.to(roomId).emit('room-users', clients);
  });

  // Cambio de vídeo
  socket.on('change-video', ({ roomId, videoId }) => {
    if (!rooms[roomId]) return;
    rooms[roomId] = {
      videoId,
      time: 0,
      isPlaying: false,
      lastUpdated: Date.now()
    };
    socket.to(roomId).emit('change-video', videoId);
  });

  // Evento PLAY
  socket.on('play', ({ roomId, time }) => {
    if (!rooms[roomId]) return;
    rooms[roomId].time = time;
    rooms[roomId].isPlaying = true;
    rooms[roomId].lastUpdated = Date.now();
    socket.to(roomId).emit('play', time);
  });

  // Evento PAUSE
  socket.on('pause', ({ roomId, time }) => {
    if (!rooms[roomId]) return;
    rooms[roomId].time = time;
    rooms[roomId].isPlaying = false;
    rooms[roomId].lastUpdated = Date.now();
    socket.to(roomId).emit('pause', time);
  });

  // Evento SEEK (saltar a otro segundo)
  socket.on('seek', ({ roomId, time }) => {
    if (!rooms[roomId]) return;
    rooms[roomId].time = time;
    rooms[roomId].lastUpdated = Date.now();
    socket.to(roomId).emit('seek', time);
  });

  socket.on('disconnect', () => {
    if (socket.roomId) {
      const clients = io.sockets.adapter.rooms.get(socket.roomId)?.size || 0;
      io.to(socket.roomId).emit('room-users', clients);
    }
    console.log('Usuario desconectado:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Servidor funcionando en http://localhost:${PORT}`);
});