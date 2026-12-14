# Predictive Maintenance Copilot

A comprehensive predictive maintenance application for industrial machinery using machine learning and real-time sensor data analysis.

## 📋 Project Overview

This application provides:
- Real-time monitoring of machine sensor data
- Predictive maintenance alerts using LSTM neural networks
- Historical data analysis and visualization
- Maintenance logging and tracking
- Machine health dashboard

## 🚀 Quick Start

### Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** (v18+ recommended)
- **PostgreSQL** (v18+ recommended)
- **Git**
- **npm** or **yarn**

### Installation Steps

#### 1. Clone the Repository

```bash
git clone https://github.com/Irfanzr7/maintenx-predictive-maintenance.git
cd maintenx-predictive-maintenance
```

#### 2. Install Dependencies

```bash
npm install
# or
pnpm install
# or
yarn install
```

#### 3. Set Up Environment Variables

Copy the `.env.example` file to `.env` and update the values:

```bash
cp .env.example .env        # macOS / Linux / Git Bash
copy .env.example .env      # Windows CMD
```

Edit the `.env` file with your specific configuration:

```env
# Gemini AI API Key
VITE_GEMINI_API_KEY=your-gemini-api-key

# PostgreSQL connection (used by the backend and the setup/import scripts)
DB_HOST=localhost
DB_PORT=5432
DB_NAME=predictive_maintenance
DB_USER=postgres
DB_PASSWORD=your-postgres-password
```

> `DB_PORT` is PostgreSQL's port. The default is `5432`; change it only if your PostgreSQL runs on another port.
>
> Never commit `.env`. It is listed in `.gitignore`. Variables starting with `VITE_` are bundled into the frontend, so treat the Gemini key as visible to anyone who can open the app.

#### 4. Set Up PostgreSQL Database

##### Option A: Automatic Setup (Recommended)

Run the database setup script:

```bash
npm run setup-db
```

This will:
1. Test PostgreSQL connection
2. Create the `predictive_maintenance` database if it doesn't exist
3. Apply the database schema

##### Option B: Manual Setup

If you prefer manual setup:

1. **Create the database:**
   ```bash
   psql -U postgres -h localhost -p 5432 -c "CREATE DATABASE predictive_maintenance;"
   ```

2. **Apply the schema:**
   ```bash
   psql -U postgres -h localhost -p 5432 -d predictive_maintenance -f database_schema.sql
   ```

#### 5. Import the Dataset

```bash
npm run import-data
```

The script reads `complete_database_setup.zip` directly (no need to unzip it) and imports all 877,209 hourly readings for 100 machines (2015), including failure and component-replacement records. Without this step the dashboard is empty.

The import runs in one transaction and recreates the table, so it is safe to run again.

#### 6. Start the Development Server

**Backend Server (required, run first):**
```bash
npm run server
```

The backend API will run on `http://localhost:3001`

**Frontend (in a separate terminal):**
```bash
npm run dev
```

The frontend application will be available at `http://localhost:5173`

## 🛠️ Database Schema

The application uses a PostgreSQL database with the following schema:

### Main Table: `machine_sensor_data`

| Column | Type | Description |
|--------|------|-------------|
| `id` | SERIAL | Primary key |
| `datetime` | TIMESTAMP | Timestamp of sensor reading |
| `machine_id` | INTEGER | Unique machine identifier |
| `volt` | DECIMAL(10,6) | Voltage sensor reading |
| `rotate` | DECIMAL(10,6) | Rotation speed sensor reading |
| `pressure` | DECIMAL(10,6) | Pressure sensor reading |
| `vibration` | DECIMAL(10,6) | Vibration sensor reading |
| `model` | VARCHAR(50) | Machine model type |
| `age` | INTEGER | Age of machine in years |
| `failure` | VARCHAR(50) | Failure type (none, comp1, comp2, comp3, comp4) |
| `error_id` | VARCHAR(50) | Error identifier |
| `component` | VARCHAR(50) | Component requiring maintenance |

### Indexes

The database includes optimized indexes for performance:
- `idx_machine_sensor_data_datetime` - For time-based queries
- `idx_machine_sensor_data_machine_id` - For machine-specific queries
- `idx_machine_sensor_data_failure` - For failure analysis
- `idx_machine_sensor_data_machine_datetime` - Composite index for common queries

## 🔧 Configuration

### Database Configuration

Only the Node.js side talks to PostgreSQL. `server.cjs`, `setup_db.cjs` and `import_data.cjs` all read the `DB_*` variables from `.env` (through `db.config.cjs`). The frontend never connects to the database directly; it calls the backend API (`VITE_API_URL`, default `http://localhost:3001`).

### Backend API

| Endpoint | Description |
|----------|-------------|
| `GET /api/machines` | Latest 10,000 sensor readings (used for the dashboard and the LSTM input) |
| `GET /api/maintenance-logs` | Every component replacement and failure recorded in the dataset |
| `GET /api/health` | Health check with database status |

### Machine Learning Model

The LSTM model for predictive maintenance is located in:
```
public/lstm_tfjs/
```

This includes:
- `model.json` - Model architecture
- `group1-shard1of1.bin` - Model weights

The model was exported from Keras 3, whose `model.json` format TensorFlow.js cannot read (`An InputLayer should be passed either a batchInputShape or an inputShape`). `model.json` has been rewritten into the Keras 2 `Sequential` format that TensorFlow.js understands. The weights are unchanged. If you export a new model from Keras 3, convert it the same way:

```bash
python scripts/convert_keras3_tfjs.py path/to/exported/model.json public/lstm_tfjs/model.json
```

Model input: the last 30 hourly readings of a machine, 4 features in the order `pressure, rotate, vibration, volt`, shape `[1, 30, 4]`. Output: failure probability (sigmoid), shown as risk %. Status: `> 60%` Critical, `> 30%` Warning, otherwise Normal. If the model cannot be loaded, the app shows the risk as `n/a` instead of a made-up number.

## 📂 Project Structure

```
.
├── public/                  # Static assets
│   ├── lstm_tfjs/           # LSTM model files
│   └── vite.svg             # Vite logo
├── src/                     # React source code
│   ├── components/          # React components
│   ├── App.jsx              # Main application
│   └── App.css              # Main styles
├── database_schema.sql      # Database schema definition
├── complete_database_setup.zip # Full dataset (SQL inside a zip)
├── server.cjs               # Backend API server
├── setup_db.cjs             # Database setup script
├── import_data.cjs          # Data import script
├── db.config.cjs            # Database configuration
├── .env.example             # Template for your local .env
├── package.json             # Project dependencies
└── README.md                # This file
```

## 🎯 Available Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start frontend development server |
| `npm run server` | Start backend API server |
| `npm run build` | Build for production |
| `npm run preview` | Preview production build |
| `npm run lint` | Run ESLint |
| `npm run setup-db` | Set up PostgreSQL database |
| `npm run import-data` | Import the dataset from the zip |

## 🔍 Troubleshooting

### Database Connection Issues

If you encounter database connection errors:

1. **Verify PostgreSQL is running**:
   ```bash
   psql -U postgres -h localhost -p 5432 -c "SELECT version();"
   ```

2. **Check database exists**:
   ```bash
   psql -U postgres -h localhost -p 5432 -c "\l"
   ```

3. **Verify credentials**: Ensure `.env` file has correct database credentials

### Common Errors

**Error: database "predictive_maintenance" does not exist**
- Run `npm run setup-db` to create the database

**Error: connection refused**
- Ensure PostgreSQL is running and `DB_PORT` in `.env` matches its port (default 5432)
- Check your PostgreSQL configuration

**Error: password authentication failed**
- Verify the password in `.env` matches your PostgreSQL user password

## 📊 Data Import Process

The `import_data.cjs` script:

1. Connects to PostgreSQL using the `DB_*` values in `.env`
2. Reads `complete_database_setup.sql` if it exists, otherwise reads it straight out of `complete_database_setup.zip`
3. Strips comment lines, then runs every statement in a single transaction (all or nothing)
4. Validates the import with a record count
5. Shows a sample data preview

## 🔒 Security Notes

- **Never commit your `.env` file** with actual API keys or passwords
- Use environment variables for sensitive data
- The `.gitignore` file should include `.env`

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -am 'Add some feature'`
4. Push to the branch: `git push origin feature/your-feature`
5. Create a pull request

## 📜 License

This project is licensed under the MIT License.

## 📞 Support

For issues or questions, please open a GitHub issue or contact the project maintainers.

---

**Happy coding!** 🚀 The Predictive Maintenance Copilot team.
