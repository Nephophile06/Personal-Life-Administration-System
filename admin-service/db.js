'use strict';

const oracledb = require('oracledb');

oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
oracledb.autoCommit = false;

const ORACLE_CONFIG = {
  user: process.env.ORACLE_USER || 'c##puffy_admin',
  password: process.env.ORACLE_PASSWORD || 'puffy',
  connectString: process.env.ORACLE_CONNECT_STRING || 'localhost:1521/XE',
  poolMin: 1,
  poolMax: 6,
  poolIncrement: 1,
};

let poolPromise = null;

async function getPool() {
  if (!poolPromise) {
    poolPromise = oracledb.createPool(ORACLE_CONFIG).catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

async function withConnection(fn) {
  const pool = await getPool();
  const conn = await pool.getConnection();
  try {
    return await fn(conn);
  } finally {
    await conn.close();
  }
}

async function closePool() {
  if (!poolPromise) return;
  try {
    const pool = await poolPromise;
    await pool.close(2);
  } finally {
    poolPromise = null;
  }
}

module.exports = {
  oracledb,
  ORACLE_CONFIG,
  getPool,
  withConnection,
  closePool,
};
