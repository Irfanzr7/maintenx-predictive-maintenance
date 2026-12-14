// Import Data Script
// Mengimpor complete_database_setup.sql (atau langsung dari complete_database_setup.zip) ke PostgreSQL.
// Koneksi database diambil dari .env lewat db.config.cjs (DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD).

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');

const { config, dbName } = require('./db.config.cjs');

const SQL_FILE = 'complete_database_setup.sql';
const ZIP_FILE = 'complete_database_setup.zip';

const pool = new Pool({
  ...config,
  database: dbName,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

// Baca isi SQL: pakai file .sql kalau ada, kalau tidak ambil dari .zip
function readSqlContent() {
  const sqlPath = path.join(__dirname, SQL_FILE);
  if (fs.existsSync(sqlPath)) {
    console.log(`📖 Reading ${SQL_FILE}...`);
    return fs.readFileSync(sqlPath, 'utf8');
  }

  const zipPath = path.join(__dirname, ZIP_FILE);
  if (fs.existsSync(zipPath)) {
    console.log(`📦 Reading ${SQL_FILE} from ${ZIP_FILE}...`);
    const zip = new AdmZip(zipPath);
    const entry = zip.getEntry(SQL_FILE);
    if (!entry) {
      throw new Error(`${SQL_FILE} not found inside ${ZIP_FILE}`);
    }
    return entry.getData().toString('utf8');
  }

  throw new Error(`Neither ${SQL_FILE} nor ${ZIP_FILE} found in ${__dirname}`);
}

// Pecah file SQL jadi statement. Baris komentar (--) dibuang dulu supaya
// statement yang diawali komentar tidak ikut terlewat.
function splitStatements(sqlContent) {
  return sqlContent
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((stmt) => stmt.trim())
    .filter((stmt) => stmt.length > 0);
}

async function importData() {
  console.log('🚀 Starting data import process...\n');

  let client;
  try {
    client = await pool.connect();
    console.log('✅ Database connection successful');
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    console.error('💡 Check DB_* values in .env and run "npm run setup-db" first');
    process.exit(1);
  }

  try {
    const sqlContent = readSqlContent();
    console.log(`✅ SQL loaded (${(sqlContent.length / 1e6).toFixed(1)} MB)`);

    const statements = splitStatements(sqlContent);
    console.log(`📝 Found ${statements.length} SQL statements to execute`);
    console.log('\n🔄 Executing SQL statements (in one transaction)...');

    await client.query('BEGIN');
    for (let i = 0; i < statements.length; i++) {
      try {
        await client.query(statements[i]);
      } catch (error) {
        console.error(`❌ Error executing statement ${i + 1}:`, error.message);
        console.error('Statement:', statements[i].substring(0, 100) + '...');
        throw error;
      }
      if ((i + 1) % 100 === 0) {
        console.log(`✅ Executed ${i + 1}/${statements.length} statements...`);
      }
    }
    await client.query('COMMIT');

    console.log('\n🎉 Import completed!');

    const result = await client.query(
      'SELECT COUNT(*)::int AS total_records FROM machine_sensor_data'
    );
    console.log(`📊 Total records in database: ${result.rows[0].total_records}`);

    const sampleResult = await client.query(
      'SELECT * FROM machine_sensor_data ORDER BY id LIMIT 5'
    );
    console.log('\n📋 Sample data:');
    console.table(sampleResult.rows);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('❌ Import failed, no changes were saved:', error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

importData();
