const mysql = require('mysql2/promise');

const pool = mysql.createPool({
    host:               process.env.DB_HOST     || 'localhost',
    port:               process.env.DB_PORT     || 3306,
    user:               process.env.DB_USER     || 'root',
    password:           process.env.DB_PASS     || '',
    database:           process.env.DB_NAME     || 'filac',
    charset:            'utf8mb4',
    waitForConnections: true,
    connectionLimit:    10,
    timezone:           'local'
});

const db = {
    query: async function(sql, params) {
        const [rows] = await pool.execute(sql, params || []);
        return rows;
    },
    fetchAll: async function(sql, params) {
        const [rows] = await pool.execute(sql, params || []);
        return rows;
    },
    fetchOne: async function(sql, params) {
        const [rows] = await pool.execute(sql, params || []);
        return rows[0] || null;
    },
    fetchValue: async function(sql, params) {
        const [rows] = await pool.execute(sql, params || []);
        if (!rows[0]) return null;
        return Object.values(rows[0])[0];
    },
    insert: async function(table, data) {
        const keys   = Object.keys(data);
        const vals   = Object.values(data);
        const cols   = keys.map(function(k) { return '`' + k + '`'; }).join(', ');
        const holders = keys.map(function() { return '?'; }).join(', ');
        const [result] = await pool.execute('INSERT INTO `' + table + '` (' + cols + ') VALUES (' + holders + ')', vals);
        return result.insertId;
    },
    update: async function(table, data, where, whereParams) {
        const keys = Object.keys(data);
        const vals = Object.values(data);
        const set  = keys.map(function(k) { return '`' + k + '` = ?'; }).join(', ');
        const [result] = await pool.execute('UPDATE `' + table + '` SET ' + set + ' WHERE ' + where, vals.concat(whereParams || []));
        return result.affectedRows;
    },
    pool: pool
};

module.exports = db;
