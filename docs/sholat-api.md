# API Muslim — Sholat

Version: `v3.1.3`

API Komprehensif untuk kebutuhan Muslim di Indonesia, menyediakan data jadwal sholat, arah kiblat, konversi kalender Hijriah, dan berbagai alat bantu lainnya. Semua endpoint dirancang untuk kemudahan penggunaan dan integrasi

alQuran dan lainnya, *insyaAllah*, segera.

## 📬 Kontak
Saran, ide, diskusi dan komunikasi dapat melalui:
- 👥 Telegram [@ApiMuslim](https://t.me/apimuslim)
- ✉️ Email banghasan@gmail.com


**Base URL:** `https://api.myquran.com/v3/`

## Endpoints

### GET `/sholat`

**Informasi Sholat**

Menampilkan metadata jadwal sholat nasional serta sumber data resmi Kementerian Agama RI.

#### Responses

##### `200` Informasi jadwal sholat tersedia.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [True]`
*example:* `true`
- **`message`** · **required**: `string`
*example:* `"success"`
- **`data`** · **required**: `object`
- **`name`** · **required**: `string`
*example:* `"Jadwal Sholat"`
- **`desc`** · **required**: `string`
*example:* `"API jadwal Sholat bersumber dari Kementrian Agama Indonesia"`
- **`lang`** · **required**: `string`
*example:* `"Indonesia"`
- **`last_update`** · **required**: `string`
*example:* `"25 November 2025"`
- **`source`** · **required**: `string`
*example:* `"bimasislam.kemenag.go.id"`

---

### GET `/sholat/kabkota/semua`

**Kab/kota Semua**

Daftar lengkap seluruh kabupaten/kota yang tersedia.
Alias:
 - `/sholat/kabkota/all`
 - `/sholat/kota/semua`
 - `/sholat/kota/all`

#### Responses

##### `200` Daftar kab/kota berhasil dimuat.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [True]`
*example:* `true`
- **`message`** · **required**: `string`
*example:* `"success"`
- **`data`** · **required**: `array`
*items:*
`object`
- **`id`** · **required**: `string`
*example:* `"eda80a3d5b344bc40f3bc04f65b7a357"`
- **`lokasi`** · **required**: `string`
*example:* `"KOTA KEDIRI"`

---

### GET `/sholat/kabkota/{id}`

**Kab/kota Berdasar ID**

Mendapatkan kabupaten atau kota berdasarkan ID.
Alias:
 - `/sholat/kota/{id}`

#### Parameters

| Name | In | Required | Type | Description |
|------|----|---------|------|-------------|
| `id` | path | True | string |  |

#### Responses

##### `200` Data ditemukan.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [True]`
*example:* `true`
- **`message`** · **required**: `string`
*example:* `"success"`
- **`data`** · **required**: `array`
*items:*
`object`
- **`id`** · **required**: `string`
*example:* `"eda80a3d5b344bc40f3bc04f65b7a357"`
- **`lokasi`** · **required**: `string`
*example:* `"KOTA KEDIRI"`

##### `404` Data tidak ditemukan.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [False]`
*example:* `false`
- **`message`** · **required**: `string`
*example:* `"Data tidak ditemukan."`

---

### GET `/sholat/kabkota/cari/{keyword}`

**Kab/kota Pencarian**

Pencarian Kabupaten atau Kota berdasarkan kata kunci.
Alias:
 - `/sholat/kabkota/find/{keyword}`
 - `/sholat/kota/cari/{keyword}`
 - `/sholat/kota/find/{keyword}`

#### Parameters

| Name | In | Required | Type | Description |
|------|----|---------|------|-------------|
| `keyword` | path | True | string |  |

#### Responses

##### `200` Pencarian berhasil.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [True]`
*example:* `true`
- **`message`** · **required**: `string`
*example:* `"success"`
- **`data`** · **required**: `array`
*items:*
`object`
- **`id`** · **required**: `string`
*example:* `"eda80a3d5b344bc40f3bc04f65b7a357"`
- **`lokasi`** · **required**: `string`
*example:* `"KOTA KEDIRI"`

##### `400` Keyword tidak valid.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [False]`
*example:* `false`
- **`message`** · **required**: `string`
*example:* `"Data tidak ditemukan."`

##### `404` Tidak ada data yang cocok.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [False]`
*example:* `false`
- **`message`** · **required**: `string`
*example:* `"Data tidak ditemukan."`

---

### POST `/sholat/kabkota/cari`

**Kab/kota Pencarian (POST)**

Pencarian Kabupaten atau Kota melalui body JSON.
Alias:
 - `/sholat/kabkota/find`
 - `/sholat/kota/cari`
 - `/sholat/kota/find`

#### Request Body

**Content-Type:** `application/json`

`object`
- **`keyword`** · **required**: `string`
*example:* `"kediri"`

#### Responses

##### `200` Pencarian berhasil.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [True]`
*example:* `true`
- **`message`** · **required**: `string`
*example:* `"success"`
- **`data`** · **required**: `array`
*items:*
`object`
- **`id`** · **required**: `string`
*example:* `"eda80a3d5b344bc40f3bc04f65b7a357"`
- **`lokasi`** · **required**: `string`
*example:* `"KOTA KEDIRI"`

##### `400` Keyword tidak valid.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [False]`
*example:* `false`
- **`message`** · **required**: `string`
*example:* `"Data tidak ditemukan."`

##### `404` Tidak ada data yang cocok.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [False]`
*example:* `false`
- **`message`** · **required**: `string`
*example:* `"Data tidak ditemukan."`

---

### GET `/sholat/jadwal/{id}/today`

**❤️ Jadwal Sholat Hari Ini**

Menampilkan jadwal sholat kab/kota untuk tanggal hari ini berdasarkan zona waktu pilihan.

#### Parameters

| Name | In | Required | Type | Description |
|------|----|---------|------|-------------|
| `id` | path | True | string |  |
| `tz` | query | False | string | Zona waktu perhitungan jadwal. Default Asia/Jakarta. |
| `utc` | query | False | string | Alias parameter zona waktu. |

#### Responses

##### `200` Jadwal hari ini berhasil ditemukan.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [True]`
*example:* `true`
- **`message`** · **required**: `string`
*example:* `"success"`
- **`data`** · **required**: `object`
- **`id`** · **required**: `string`
*example:* `"eda80a3d5b344bc40f3bc04f65b7a357"`
- **`kabko`** · **required**: `string`
*example:* `"KOTA KEDIRI"`
- **`prov`** · **required**: `string`
*example:* `"JAWA TIMUR"`
- **`jadwal`** · **required**: `object`
*example:* `{"2026-06-23": {"tanggal": "Selasa, 23/06/2026", "imsak": "04:13", "subuh": "04:23", "terbit": "05:41", "dhuha": "06:10", "dzuhur": "11:38", "ashar": "14:57", "maghrib": "17:27", "isya": "18:42"}}`

##### `404` Data tidak ditemukan untuk hari ini.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [False]`
*example:* `false`
- **`message`** · **required**: `string`
*example:* `"Data tidak ditemukan."`

---

### GET `/sholat/jadwal/{id}/{period}`

**Jadwal Sholat**

Jadwal sholat harian (`YYYY-MM-DD`) atau bulanan (`YYYY-MM`) berdasarkan ID kab/kota.

#### Parameters

| Name | In | Required | Type | Description |
|------|----|---------|------|-------------|
| `id` | path | True | string |  |
| `period` | path | True | string | Gunakan format `YYYY-MM` untuk bulanan atau `YYYY-MM-DD` untuk harian. |

#### Responses

##### `200` Jadwal ditemukan.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [True]`
*example:* `true`
- **`message`** · **required**: `string`
*example:* `"success"`
- **`data`** · **required**: `object`
- **`id`** · **required**: `string`
*example:* `"eda80a3d5b344bc40f3bc04f65b7a357"`
- **`kabko`** · **required**: `string`
*example:* `"KOTA KEDIRI"`
- **`prov`** · **required**: `string`
*example:* `"JAWA TIMUR"`
- **`jadwal`** · **required**: `object`
*example:* `{"2026-06-23": {"tanggal": "Selasa, 23/06/2026", "imsak": "04:13", "subuh": "04:23", "terbit": "05:41", "dhuha": "06:10", "dzuhur": "11:38", "ashar": "14:57", "maghrib": "17:27", "isya": "18:42"}}`

##### `400` Format tanggal tidak valid.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [False]`
*example:* `false`
- **`message`** · **required**: `string`
*example:* `"Data tidak ditemukan."`

##### `404` Data tidak ditemukan.

**Content-Type:** `application/json`

`object`
- **`status`** · **required**: `boolean · enum: [False]`
*example:* `false`
- **`message`** · **required**: `string`
*example:* `"Data tidak ditemukan."`

---

## Schemas

### ErrorResponse

`object`
- **`status`** · **required**: `boolean · enum: [False]`
*example:* `false`
- **`message`** · **required**: `string`
*example:* `"Data tidak ditemukan."`

---

### JadwalData

`object`
- **`id`** · **required**: `string`
*example:* `"eda80a3d5b344bc40f3bc04f65b7a357"`
- **`kabko`** · **required**: `string`
*example:* `"KOTA KEDIRI"`
- **`prov`** · **required**: `string`
*example:* `"JAWA TIMUR"`
- **`jadwal`** · **required**: `object`
*example:* `{"2026-06-23": {"tanggal": "Selasa, 23/06/2026", "imsak": "04:13", "subuh": "04:23", "terbit": "05:41", "dhuha": "06:10", "dzuhur": "11:38", "ashar": "14:57", "maghrib": "17:27", "isya": "18:42"}}`

---

### JadwalEntry

`object`
- **`tanggal`** · **required**: `string`
*example:* `"Selasa, 23/06/2026"`
- **`imsak`** · **required**: `string`
*example:* `"04:13"`
- **`subuh`** · **required**: `string`
*example:* `"04:23"`
- **`terbit`** · **required**: `string`
*example:* `"05:41"`
- **`dhuha`** · **required**: `string`
*example:* `"06:10"`
- **`dzuhur`** · **required**: `string`
*example:* `"11:38"`
- **`ashar`** · **required**: `string`
*example:* `"14:57"`
- **`maghrib`** · **required**: `string`
*example:* `"17:27"`
- **`isya`** · **required**: `string`
*example:* `"18:42"`

---

### JadwalResponse

`object`
- **`status`** · **required**: `boolean · enum: [True]`
*example:* `true`
- **`message`** · **required**: `string`
*example:* `"success"`
- **`data`** · **required**: `object`
- **`id`** · **required**: `string`
*example:* `"eda80a3d5b344bc40f3bc04f65b7a357"`
- **`kabko`** · **required**: `string`
*example:* `"KOTA KEDIRI"`
- **`prov`** · **required**: `string`
*example:* `"JAWA TIMUR"`
- **`jadwal`** · **required**: `object`
*example:* `{"2026-06-23": {"tanggal": "Selasa, 23/06/2026", "imsak": "04:13", "subuh": "04:23", "terbit": "05:41", "dhuha": "06:10", "dzuhur": "11:38", "ashar": "14:57", "maghrib": "17:27", "isya": "18:42"}}`

---

### Location

`object`
- **`id`** · **required**: `string`
*example:* `"eda80a3d5b344bc40f3bc04f65b7a357"`
- **`lokasi`** · **required**: `string`
*example:* `"KOTA KEDIRI"`

---

### SholatInfo

`object`
- **`name`** · **required**: `string`
*example:* `"Jadwal Sholat"`
- **`desc`** · **required**: `string`
*example:* `"API jadwal Sholat bersumber dari Kementrian Agama Indonesia"`
- **`lang`** · **required**: `string`
*example:* `"Indonesia"`
- **`last_update`** · **required**: `string`
*example:* `"25 November 2025"`
- **`source`** · **required**: `string`
*example:* `"bimasislam.kemenag.go.id"`

---

### SholatInfoResponse

`object`
- **`status`** · **required**: `boolean · enum: [True]`
*example:* `true`
- **`message`** · **required**: `string`
*example:* `"success"`
- **`data`** · **required**: `object`
- **`name`** · **required**: `string`
*example:* `"Jadwal Sholat"`
- **`desc`** · **required**: `string`
*example:* `"API jadwal Sholat bersumber dari Kementrian Agama Indonesia"`
- **`lang`** · **required**: `string`
*example:* `"Indonesia"`
- **`last_update`** · **required**: `string`
*example:* `"25 November 2025"`
- **`source`** · **required**: `string`
*example:* `"bimasislam.kemenag.go.id"`

---

### SholatResponse

`object`
- **`status`** · **required**: `boolean · enum: [True]`
*example:* `true`
- **`message`** · **required**: `string`
*example:* `"success"`
- **`data`** · **required**: `array`
*items:*
`object`
- **`id`** · **required**: `string`
*example:* `"eda80a3d5b344bc40f3bc04f65b7a357"`
- **`lokasi`** · **required**: `string`
*example:* `"KOTA KEDIRI"`

---
