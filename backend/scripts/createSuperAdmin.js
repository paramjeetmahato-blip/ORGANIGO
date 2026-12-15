const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const readline = require("readline");

require("dotenv").config();

const User = require("../models/User");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const ask = (question) =>
  new Promise((resolve) => {
    rl.question(question, resolve);
  });

// Hide password while typing
const askPassword = () =>
  new Promise((resolve) => {
    process.stdout.write("Enter Super Admin Password: ");

    let password = "";

    const stdin = process.stdin;

    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    const onData = (key) => {
      if (key === "\u0003") {
        process.exit();
      }

      if (key === "\r" || key === "\n") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        process.stdout.write("\n");
        resolve(password);
      } else if (key === "\u007f" || key === "\b") {
        password = password.slice(0, -1);
      } else {
        password += key;
      }
    };

    stdin.on("data", onData);
  });

const createSuperAdmin = async () => {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI missing in .env");
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET missing in .env");
    }

    await mongoose.connect(process.env.MONGO_URI, { family: 4 });

    console.log("\nMongoDB Connected!");

    const name = (await ask("Enter Super Admin Name: ")).trim();
    const phone = (await ask("Enter Mobile Number: ")).trim();
    const password = await askPassword();

    if (!name || name.length < 3) {
      throw new Error("Name must contain at least 3 characters.");
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      throw new Error("Enter a valid 10-digit Indian mobile number.");
    }

    if (password.length < 8) {
      throw new Error("Password must contain at least 8 characters.");
    }

    const existingUser = await User.findOne({ phone });

    if (existingUser) {
      throw new Error(
        "This mobile number is already registered. Use another number."
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const superAdmin = await User.create({
      name,
      phone,
      password: passwordHash,
      role: "superadmin",
      isActive: true,
    });

    console.log("\nSuper Admin Created Successfully!");

    console.log({
      id: superAdmin._id.toString(),
      name: superAdmin.name,
      role: superAdmin.role,
      isActive: superAdmin.isActive,
    });

  } catch (error) {
    console.error("\nError:", error.message);
  } finally {
    rl.close();
    await mongoose.disconnect();
    process.exit(0);
  }
};

createSuperAdmin();