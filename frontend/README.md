# Frontend Manajemen Hotspot MikroTik

Struktur ini berisi frontend CRUD untuk menambahkan, menghapus, dan mengedit pengguna hotspot MikroTik.

## File

- `index.html` - halaman utama aplikasi
- `styles.css` - tampilan dashboard dan form
- `app.js` - logic CRUD, render tabel, dan service API

## Cara Menjalankan

Buka `index.html` langsung di browser, lalu jalankan backend:

```text
npm start
```

Secara default aplikasi memanggil backend di:

```text
http://localhost:3000/api
```

Backend sudah diarahkan ke MikroTik:

```text
192.168.25.1
```

Buat file `.env` dari `.env.example`, lalu isi username dan password MikroTik yang benar.

Aktifkan API di MikroTik:

```text
/ip service enable api
/ip service set api address=192.168.25.0/24
```

## Endpoint Backend yang Diharapkan

Backend dapat dibuat dengan service MikroTik API atau SSH. Frontend mengharapkan endpoint berikut:

```text
GET    /api/hotspot-users
POST   /api/hotspot-users
PUT    /api/hotspot-users/:id
DELETE /api/hotspot-users/:id
```

Contoh body untuk `POST` dan `PUT`:

```json
{
  "username": "siswa01",
  "password": "hotspot123",
  "downloadSpeed": 5,
  "uploadSpeed": 2
}
```

Pada backend MikroTik, nilai speed dapat diterjemahkan menjadi limit rate seperti:

```text
uploadSpeed/downloadSpeed = 2M/5M
```
