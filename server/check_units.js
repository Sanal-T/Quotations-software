const db = require('./db');

db.all("SELECT DISTINCT unit FROM materials WHERE unit IS NOT NULL AND unit != '' ORDER BY unit ASC", [], (err, rows) => {
  if (err) {
    console.error(err);
    return;
  }
  console.log("DISTINCT UNITS IN DB:", rows.map(r => r.unit));
});
