const { Pool } = require('pg');
require('dotenv').config();

// Validamos que las variables esenciales existan antes de crear el Pool
const requiredEnv = ['DB_USER', 'DB_PASSWORD', 'DB_NAME', 'DB_HOST'];
requiredEnv.forEach(variable => {
    if (!process.env[variable]) {
        console.error(`❌ ERROR: Falta la variable de entorno ${variable}`);
        process.exit(1);
    }
});

const pool = new Pool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 5432,
    // Añadimos un límite de conexiones para no saturar la base de datos
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
});

// Evento para detectar errores en clientes inactivos
pool.on('error', (err) => {
    console.error('❌ Error inesperado en el pool de PostgreSQL:', err);
});

pool.on('connect', () => {
    console.log('🟢 Conexión establecida con PostgreSQL');
});

module.exports = pool;