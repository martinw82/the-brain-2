import('mysql2/promise').then(async ({ createConnection }) => {
  const db = await createConnection({
    host: 'gateway01.eu-central-1.prod.aws.tidbcloud.com',
    port: 4000,
    user: 'YbciHGZkHDgJ1BF.root',
    password: '9gD87y2hnN9ivHeu',
    database: 'the_brain',
    ssl: { rejectUnauthorized: true }
  });
  const [rows] = await db.execute('SELECT id, name FROM projects LIMIT 5');
  console.log(JSON.stringify(rows, null, 2));
  await db.end();
});