require('dotenv').config();

const express = require('express');
const path = require('path');
const fs = require('fs');
const morgan = require('morgan');
const cors = require('cors');
const helmet = require('helmet');
const { requireAuth, requireAdmin } = require('./middlewares/auth');
const productRoutes = require('./routes/product.routes');
const authRoutes = require('./routes/auth.routes');
const orderRoutes = require('./routes/order.routes');
const categoryRoutes = require('./routes/category.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const customerRoutes = require('./routes/customer.routes');
const userRoutes = require('./routes/user.routes');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// ==============================
// VALIDACIONES DE ENTORNO
// ===============================
if (!process.env.JWT_SECRET || !String(process.env.JWT_SECRET).trim()) {
  throw new Error('Falta configurar JWT_SECRET en el archivo .env');
}

// ===============================
// CREAR CARPETAS NECESARIAS
// ===============================
const publicDir = path.join(__dirname, '..', 'public');
const uploadsDir = path.join(__dirname, '..', 'uploads');

[uploadsDir].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// ===============================
// CORS
// ===============================
function getAllowedOrigins() {
  const raw = process.env.CORS_ORIGIN || '';
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

const allowedOrigins = getAllowedOrigins();

app.use(
  cors({
    origin(origin, callback) {
      // Permite herramientas locales como Postman o requests server-to-server
      if (!origin) {
        return callback(null, true);
      }

      // Si no configuraste CORS_ORIGIN, en desarrollo permite el mismo origen
      if (allowedOrigins.length === 0) {
        return callback(null, true);
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error('Origen no permitido por CORS'));
    },
    credentials: true
  })
);

// ===============================
// SEGURIDAD
// ===============================
app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        scriptSrcAttr: ["'none'"],
        styleSrc: ["'self'", "https://fonts.googleapis.com"],
        styleSrcAttr: ["'none'"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
        baseUri: ["'self'"],
        formAction: ["'self'"]
      }
    }
  })
);

// ===============================
// MIDDLEWARES
// ===============================
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ===============================
// ARCHIVOS ESTÁTICOS
// ===============================
app.use(express.static(publicDir));

app.use(
  '/uploads',
  express.static(uploadsDir, {
    index: false,
    maxAge: '7d'
  })
);

// ===============================
// RUTAS API
// ===============================
app.use('/api/products', productRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/categories', requireAuth, requireAdmin, categoryRoutes);
app.use('/api/dashboard', requireAuth, requireAdmin, dashboardRoutes);
app.use('/api/customers', requireAuth, requireAdmin, customerRoutes);
app.use('/api/users', userRoutes);

// ===============================
// VERIFICAR SESIÓN
// ===============================
app.get('/api/me', requireAuth, (req, res) => {
  res.json({
    user: req.user
  });
});

// ===============================
// HEALTHCHECK
// ===============================
app.get('/health', (req, res) => {
  res.json({
    ok: true,
    app: 'alpaca-rantiykuy',
    time: new Date().toISOString()
  });
});

// ===============================
// FRONTEND
// ===============================
app.get('/', (req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

// ===============================
// 404 API
// ===============================
app.use('/api', (req, res) => {
  res.status(404).json({
    error: 'Ruta API no encontrada'
  });
});

// ===============================
// ERROR HANDLER
// ===============================
app.use((err, req, res, next) => {
  console.error('Server error:', err);

  const status = err.status || 500;
  const message =
    process.env.NODE_ENV === 'development'
      ? err.message
      : 'Error interno del servidor';

  res.status(status).json({
    error: message
  });
});

// ===============================
// INICIAR SERVIDOR
// ===============================
app.listen(PORT, () => {
  console.log('======================================');
  console.log('🚀 Servidor Alpaca Rantiykuy iniciado');
  console.log(`🌐 http://localhost:${PORT}`);
  console.log('======================================');
});

module.exports = app;