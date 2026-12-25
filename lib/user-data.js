'use strict';
/**
 * Export and delete for one person (octopus-kit/server/user-data.js, Account page in octopus-auth).
 * Everything budget keeps about somebody is in their own database file, so delete removes the file.
 */
const fs = require('fs');
const { dumpDatabase } = require('octopus-kit/server');

/** `ensure(username)` creates missing tables; `forget(username)` drops "this account is set up". */
module.exports = ({ getDatabase, ensure, forget }) => ({
    async exportData({ username }) {
        if (!fs.existsSync(getDatabase.storageOf(username))) return {}; // asking must not create one
        await ensure(username);
        return dumpDatabase(getDatabase(username).sequelize);
    },
    async deleteData({ username }) {
        const had = await getDatabase.remove(username);
        forget(username);
        return { database: had ? 1 : 0 };
    },
});
