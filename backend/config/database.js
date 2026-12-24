const mongoose = require("mongoose");

// =================================
// ORGANIGO DATABASE CONNECTION
// =================================

const connectDB = async () => {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing in .env file");
    }

    // V146_DATABASE_POOL
    const maxPoolSize = Number(
      process.env.DB_MAX_POOL_SIZE || 20
    );

    if (
      !Number.isInteger(maxPoolSize) ||
      maxPoolSize < 1 ||
      maxPoolSize > 200
    ) {
      throw new Error("Invalid DB_MAX_POOL_SIZE");
    }

    await mongoose.connect(process.env.MONGO_URI, {
      maxPoolSize,
      minPoolSize: 0,
      maxConnecting: 2,
      maxIdleTimeMS: 60000,
      serverSelectionTimeoutMS: 10000,
      waitQueueTimeoutMS: 5000,
      connectTimeoutMS: 10000
    });

    console.log("MongoDB Connected Successfully!");

  } catch (error) {
    console.error("MongoDB Connection Failed:", error.message);

    throw error;
  }
};

module.exports = connectDB;