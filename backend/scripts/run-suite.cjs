const { MongoMemoryReplSet } =
  require("mongodb-memory-server");

const { spawn } = require("node:child_process");
const path = require("node:path");

async function main() {
  let replica;

  try {
    replica = await MongoMemoryReplSet.create({
      instanceOpts: [
        { ip: "127.0.0.1", launchTimeout: 120000 }
      ],
      replSet: {
        count: 1,
        ip: "127.0.0.1",
        storageEngine: "wiredTiger"
      }
    });

    const uri = replica.getUri();

    if (!/^mongodb:\/\/127\.0\.0\.1:\d+\/\?replicaSet=[a-zA-Z0-9_-]+$/.test(uri)) {
      throw new Error("Unsafe test database URI.");
    }

    console.log("ISOLATED TEST DATABASE READY");

    const env = {
      ...process.env,
      NODE_ENV: "test",
      COMMERCE_TEST_URI: uri,
      MONGO_URI: uri,
      MONGODB_URI: uri,
      JWT_SECRET: require("node:crypto")
        .randomBytes(32).toString("hex")
    };

    delete env.COMMERCE_BRANCH_ID;

    const code = await new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [
    "--test",
    "--test-concurrency=2",
    ...(process.argv.length > 2
      ? process.argv.slice(2).map(arg => ({"tests/companyFinance.test.js":"modules/accounting/tests/companyFinance.test.js","tests/financeJournal.test.js":"modules/accounting/tests/financeJournal.test.js","tests/financeIsolationApi.test.js":"modules/accounting/tests/financeIsolationApi.test.js","tests/financeVoucher.test.js":"modules/accounting/tests/financeVoucher.test.js","tests/financeLedgersUnit.test.js":"modules/accounting/tests/financeLedgersUnit.test.js","tests/financeStatementsUnit.test.js":"modules/accounting/tests/financeStatementsUnit.test.js","tests/advancedInventory.test.js":"modules/inventory/tests/advancedInventory.test.js","tests/stockMovementUnit.test.js":"modules/inventory/tests/stockMovementUnit.test.js"})[arg.replaceAll("\\", "/")] || arg)
      : ["tests/**/*.test.js", "test/**/*.test.js", "modules/accounting/tests/**/*.test.js", "modules/inventory/tests/**/*.test.js"])
  ],
        {
          cwd: path.resolve(__dirname, ".."),
          env,
          stdio: "inherit"
        }
      );

      child.once("error", reject);
      child.once("exit", code => resolve(code ?? 1));
    });

    process.exitCode = code;

  } finally {
    if (replica) {
      await replica.stop();
      console.log("TEMPORARY TEST DATABASE STOPPED");
    }
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
