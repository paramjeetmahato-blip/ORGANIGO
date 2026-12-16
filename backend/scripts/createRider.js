const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const readline = require("readline");
const path = require("path");

require("dotenv").config({
  path: path.join(__dirname, "../.env"),
});

const User = require("../models/User");

// =====================================
// ORGANIGO RIDER ACCOUNT CREATION
// =====================================

const ask = (question, hidden = false) =>
  new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    if (hidden) {
      const originalWrite = rl._writeToOutput.bind(rl);
      rl._writeToOutput = (text) => {
        if (!rl.hidden) originalWrite(text);
      };
    }

    rl.question(question, (answer) => {
      rl.hidden = false;
      rl.close();

      if (hidden) process.stdout.write("\n");

      resolve(answer);
    });

    rl.hidden = hidden;

    rl.on("SIGINT", () => {
      rl.close();
      process.exit(130);
    });
  });

// =====================================
// CREATE RIDER
// =====================================

async function createRider() {
  try {
    console.log("\n=====================================");
    console.log(" ORGANIGO - RIDER REGISTRATION");
    console.log("=====================================\n");

    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI missing in backend/.env");
    }

    await mongoose.connect(process.env.MONGO_URI, {
      family: 4,
    });

    console.log("MongoDB connected successfully.");
    console.log("Database:", mongoose.connection.name);

    const name = (await ask("Enter Rider Full Name: ")).trim();

    const phone = (
      await ask("Enter Rider Mobile Number: ")
    ).trim();

    if (name.length < 3) {
      throw new Error("Name must contain at least 3 characters.");
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      throw new Error("Enter a valid 10-digit mobile number.");
    }

    const existingUser = await User.findOne({ phone });

    if (existingUser) {
      throw new Error(
        "Mobile number already registered. Use another number."
      );
    }

    const password = await ask("Enter Rider Password: ", true);

    const confirmPassword = await ask(
      "Confirm Rider Password: ",
      true
    );

    if (password.length < 8) {
      throw new Error(
        "Password must contain at least 8 characters."
      );
    }

    if (Buffer.byteLength(password, "utf8") > 72) {
      throw new Error("Password is too long.");
    }

    if (password !== confirmPassword) {
      throw new Error("Passwords do not match.");
    }

    console.log("\nName:", name);
    console.log("Mobile:", phone);
    console.log("Role: Rider");
    console.log("Database:", mongoose.connection.name);

    const confirmation = await ask(
      "\nCreate this rider account? (yes/no): "
    );

    if (confirmation.trim().toLowerCase() !== "yes") {
      console.log("Registration cancelled.");
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const rider = await User.create({
      name,
      phone,
      password: passwordHash,
      role: "rider",
      isActive: true,
    });

    console.log("\n=====================================");
    console.log(" RIDER CREATED SUCCESSFULLY");
    console.log("=====================================");

    console.log({
      userId: rider._id.toString(),
      name: rider.name,
      phone: rider.phone,
      role: rider.role,
      isActive: rider.isActive,
    });

    console.log("\nRider can now sign in.");

  } catch (error) {
    console.error("\nRegistration failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

createRider();
