const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcrypt');

const dbPath = path.resolve(__dirname, '../backend/efootball.db');
const db = new sqlite3.Database(dbPath);

async function createAdmin() {
  const hashedPassword = await bcrypt.hash('Shadab@11', 10);
  db.run(`INSERT INTO users (username, password, role) VALUES (?, ?, ?)`, 
    ['Shadab11', hashedPassword, 'admin'], 
    function(err) {
      if (err) {
        console.error('Error:', err.message);
      } else {
        console.log('Admin Shadab11 created successfully!');
      }
      db.close();
    }
  );
}

createAdmin();
