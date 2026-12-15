const mongoose = require("mongoose");

// =================================
// ORGANIGO DATABASE CONNECTION
// =================================

const connectDB = async () => {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing in .env file");
    }

    await mongoose.connect(process.env.MONGO_URI, { family: 4 });

    console.log("MongoDB Connected Successfully!");

  } catch (error) {
    console.error("MongoDB Connection Failed:", error.message);

    throw error;
  }
};

module.exports = connectDB;