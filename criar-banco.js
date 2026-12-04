
const mysql = require('mysql2/promise');

async function criarBanco() {
    let connection;

    try {
        const url = new URL(process.env.DATABASE_URL);

        connection = await mysql.createConnection({
            host: url.hostname,
            port: Number(url.port),
            user: decodeURIComponent(url.username),
            password: decodeURIComponent(url.password),
            database: 'sys',
            ssl: {}
        });

        await connection.query(
            'CREATE DATABASE IF NOT EXISTS nmdoceria'
        );

        console.log('Banco nmdoceria criado com sucesso!');

    } catch (error) {
        console.log('Erro:', error.message);

    } finally {
        if (connection) await connection.end();
    }
}

criarBanco();
