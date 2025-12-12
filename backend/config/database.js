import mysql from 'mysql2/promise';

// Database configuration (without database name initially)
const dbConfigWithoutDB = {
    host: '127.0.0.1',
    port: 3306,
    user: 'root',
    password: 'abhayd95',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
};

// Database configuration (with database name)
const dbConfig = {
    ...dbConfigWithoutDB,
    database: 'imageconverter'
};

// Create connection pool (will be initialized after database creation)
let pool = null;

// Initialize database and create tables
async function initializeDatabase() {
    try {
        // First, connect without database to create it
        const tempPool = mysql.createPool(dbConfigWithoutDB);
        const tempConnection = await tempPool.getConnection();

        // Create database if it doesn't exist
        await tempConnection.query(`CREATE DATABASE IF NOT EXISTS imageconverter`);
        tempConnection.release();
        await tempPool.end();

        // Now create the main pool with database
        pool = mysql.createPool(dbConfig);
        const connection = await pool.getConnection();

        // Create conversions table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS conversions (
                id INT AUTO_INCREMENT PRIMARY KEY,
                original_filename VARCHAR(255) NOT NULL,
                converted_filename VARCHAR(255) NOT NULL,
                original_format VARCHAR(50) NOT NULL,
                converted_format VARCHAR(50) NOT NULL,
                file_size BIGINT,
                quality INT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_created_at (created_at),
                INDEX idx_converted_format (converted_format)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);

        connection.release();

        console.log('✅ Database and tables initialized successfully');
        return true;
    } catch (error) {
        console.error('❌ Database initialization error:', error.message);
        return false;
    }
}

// Test database connection
async function testConnection() {
    try {
        if (!pool) {
            await initializeDatabase();
        }
        const connection = await pool.getConnection();
        console.log('✅ MySQL database connected successfully');
        connection.release();
        return true;
    } catch (error) {
        console.error('❌ MySQL connection error:', error.message);
        return false;
    }
}

export { pool, testConnection, initializeDatabase };