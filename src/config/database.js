const mongoose = require('mongoose');
const config = require('./env');
const logger = require('./logger');

mongoose.set('strictQuery', true);

let isConnected = false;

async function connectDatabase() {
  if (isConnected) return mongoose.connection;

  if (!config.mongodb.uri) {
    throw new Error('MONGODB_URI is not set. Please configure it in your .env file.');
  }

  mongoose.connection.on('connected', () => {
    isConnected = true;
    logger.info('MongoDB connected');
  });

  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB connection error: %s', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
    logger.warn('MongoDB disconnected');
  });

  await mongoose.connect(config.mongodb.uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10000,
  });

  return mongoose.connection;
}

async function disconnectDatabase() {
  await mongoose.disconnect();
  isConnected = false;
}

module.exports = { connectDatabase, disconnectDatabase, mongoose };
