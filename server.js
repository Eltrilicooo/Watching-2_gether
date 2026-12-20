const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.use(express.static(path.join(__dirname, 'public')));

// State for each room
const rooms = {};

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  socket.on('join-room', (roomId) => {
    socket.join(roomId);
    socket.roomId = roomId;

    if (rooms[roomId]) {
      const state = rooms[roomId];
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
        videoId: 'nb4JvCyKv4eQdU0K', // Default video ID
        time: 0,
        isPlaying: false,
        lastUpdated: Date.now()
      };
    }

    const clients = io.sockets.adapter.rooms.get(roomId)?.size || 0;
    io.to(roomId).emit('room-users', clients);
  });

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

  socket.on('play', ({ roomId, time }) => {
    if (!rooms[roomId]) return;
    rooms[roomId].time = time;
    rooms[roomId].isPlaying = true;
    rooms[roomId].lastUpdated = Date.now();
    socket.to(roomId).emit('play', time);
  });

  socket.on('pause', ({ roomId, time }) => {
    if (!rooms[roomId]) return;
    rooms[roomId].time = time;
    rooms[roomId].isPlaying = false;
    rooms[roomId].lastUpdated = Date.now();
    socket.to(roomId).emit('pause', time);
  });

  socket.on('seek', ({ roomId, time }) => {
    if (!rooms[roomId]) return;
    rooms[roomId].time = time;
    rooms[roomId].lastUpdated = Date.now();
    socket.to(roomId).emit('seek', time);
  });

  // Chat event (Text and GIFs)
  socket.on('chat-message', ({ roomId, user, text, gifUrl }) => {
    io.to(roomId).emit('chat-message', {
      senderId: socket.id,
      user,
      text,
      gifUrl,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
  });

  socket.on('disconnect', () => {
    if (socket.roomId) {
      const clients = io.sockets.adapter.rooms.get(socket.roomId)?.size || 0;
      io.to(socket.roomId).emit('room-users', clients);
    }
    console.log('User disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
