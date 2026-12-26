# RideNearby — Database Indexes Specification

This document explains every index created across the RideNearby MongoDB collections, why each index exists, and how redundant indexes were avoided.

---

## 1. Index Strategy Overview

In a real-time mobility application, query latency must remain sub-50ms even under high concurrency. We use four main categories of indexes:

1. **Unique Indexes:** Protect data integrity (preventing duplicate phone accounts, registration plates, or duplicate driver profiles).
2. **Geospatial (2dsphere) Indexes:** Allow spherical calculations on the Earth's surface for nearby pins, moving vehicles, and route corridors.
3. **Compound Indexes:** Speed up queries that filter on multiple fields together (e.g. `townId` + `status` + `expiresAt`).
4. **TTL (Time-To-Live) Indexes:** Automatically clean up expired transient records without requiring manual cron jobs.

---

## 2. Collection Index Breakdown

### 2.1 `users`
| Index Key | Type | Properties | Purpose |
| :--- | :--- | :--- | :--- |
| `{ _id: 1 }` | Standard | Default | Primary key lookup |
| `{ phoneNumber: 1 }` | Ascending | `unique: true` | Fast lookup during OTP login; guarantees phone uniqueness |
| `{ role: 1 }` | Ascending | Standard | Fast administrative filtering by role |

---

### 2.2 `drivers`
| Index Key | Type | Properties | Purpose |
| :--- | :--- | :--- | :--- |
| `{ _id: 1 }` | Standard | Default | Primary key lookup |
| `{ userId: 1 }` | Ascending | `unique: true` | Enforces that a single User account can create at most 1 driver profile |
| `{ dutyStatus: 1, verificationStatus: 1 }` | Compound | Standard | High-frequency query to locate on-duty verified drivers |

---

### 2.3 `vehicles`
| Index Key | Type | Properties | Purpose |
| :--- | :--- | :--- | :--- |
| `{ _id: 1 }` | Standard | Default | Primary key lookup |
| `{ registrationNumber: 1 }` | Ascending | `unique: true` | Prevents registering the same physical vehicle registration number twice |
| `{ driverId: 1, isActive: 1 }` | Compound | Standard | Quickly fetches active vehicles owned by a driver |

---

### 2.4 `towns`
| Index Key | Type | Properties | Purpose |
| :--- | :--- | :--- | :--- |
| `{ _id: 1 }` | Standard | Default | Primary key lookup |
| `{ name: 1, state: 1 }` | Compound | `unique: true` | Prevents accidental duplicate towns in the same state |
| `{ center: '2dsphere' }` | Geospatial | Standard | Used to locate the closest town to a user's current GPS position |
| `{ boundary: '2dsphere' }`| Geospatial | `sparse: true` | Used for polygon boundary queries; `sparse` ensures towns without boundaries do not fail indexing |

---

### 2.5 `routes`
| Index Key | Type | Properties | Purpose |
| :--- | :--- | :--- | :--- |
| `{ _id: 1 }` | Standard | Default | Primary key lookup |
| `{ townId: 1, name: 1 }` | Compound | `unique: true` | Enforces distinct route names within a town |
| `{ geometry: '2dsphere' }`| Geospatial | Standard | Allows finding which transit corridor a passenger or driver is travelling along |

---

### 2.6 `waitingpins`
| Index Key | Type | Properties | Purpose |
| :--- | :--- | :--- | :--- |
| `{ _id: 1 }` | Standard | Default | Primary key lookup |
| `{ location: '2dsphere' }`| Geospatial | Standard | Powers the driver's screen: "Find waiting passengers within 2km of my current route" |
| `{ expiresAt: 1 }` | TTL | `expireAfterSeconds: 0` | Automatically purges expired pins from MongoDB storage |
| `{ passengerId: 1 }` | Partial Unique | `partialFilterExpression: { status: 'ACTIVE' }` | **Guarantees that a passenger can only have ONE ACTIVE pin at a time**, while allowing historical records |
| `{ townId: 1, status: 1, expiresAt: 1 }` | Compound | Standard | Powers the town-wide live passenger map for drivers |

---

### 2.7 `vehiclelocations`
| Index Key | Type | Properties | Purpose |
| :--- | :--- | :--- | :--- |
| `{ _id: 1 }` | Standard | Default | Primary key lookup |
| `{ vehicleId: 1 }` | Ascending | `unique: true` | **Guarantees bounded storage:** Each vehicle only ever has 1 document in this collection |
| `{ location: '2dsphere' }`| Geospatial | Standard | Powers the passenger map: "Show moving vehicles within 3km of my location" |
| `{ townId: 1, recordedAt: -1 }` | Compound | Standard | Efficient query for all fresh vehicles active in a town, sorted by newest GPS ping |
| `{ driverId: 1 }` | Ascending | Standard | Fast lookup of a driver's currently transmitted location |

---

### 2.8 `reports`
| Index Key | Type | Properties | Purpose |
| :--- | :--- | :--- | :--- |
| `{ _id: 1 }` | Standard | Default | Primary key lookup |
| `{ status: 1, createdAt: -1 }` | Compound | Standard | Powers the Admin Dashboard queue (e.g. view all `OPEN` reports sorted by latest) |
| `{ reporterId: 1, createdAt: -1 }` | Compound | Standard | Displays report history to the reporting user |
| `{ reportedUserId: 1 }` | Ascending | `sparse: true` | Allows reviewing incident history for a flagged driver or passenger |

---

## 3. Avoiding Redundant Indexes

Mongoose schemas were audited to ensure:
- No field has both inline `index: true` and a standalone `Schema.index()` on the same single key.
- Fields covered by the leading prefix of a compound index (e.g. `townId` in `{ townId: 1, status: 1, expiresAt: 1 }`) do not have separate redundant single-column indexes.
- Sparse options are applied to optional GeoJSON or nullable foreign keys.

