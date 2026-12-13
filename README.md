# Argus
### See the state of every release.

Argus is a service-centric deployment and incident management platform designed to help engineering teams manage services, track releases, investigate incidents, correlate deployments with incidents, and document corrective actions.

It brings essential operational workflows together in one interface, providing a structured view of service health and operational history.

> **Project status:** Full-stack application implemented. Frontend and backend integration completed. Deployment is planned for a later phase.

---

## Application Screenshots

### Operational Overview
![Argus Overview](screenshots/overview.png)

### Service Registry
![Service Registry](screenshots/services.png)

### Deployment Management
![Deployment Management](screenshots/deployments.png)

### Incident Management
![Incident Management](screenshots/incidents.png)

### Postmortem Management
![Postmortems](screenshots/postmortems.png)

### Postmortem Analysis and Corrective Actions
![Postmortem Detail](screenshots/postmortem-detail.png)
---

## Features

### 1. Authentication and Access Control
- User registration and login.
- JWT-based authentication.
- Password hashing with bcrypt.
- Session restoration and logout.
- Role-based access control with Admin, Engineer, and Viewer roles.
- Protected frontend routes and backend authorization middleware.

### 2. Service Registry
- Register and manage services.
- Configure environments, criticality and repository URLs.
- Update operational status.
- Archive services without permanently deleting records.
- Enforce owner-based access restrictions.

### 3. Deployment Management
- Create and track deployments.
- Record release versions, environments, release notes and commit SHAs.
- Track deployment lifecycle transitions.
- Record start and completion timestamps.
- View incidents associated with deployments.

### 4. Incident Management
- Report incidents against registered services.
- Categorize incidents by severity (SEV-1 to SEV-4).
- Track incident lifecycle and status transitions.
- Update severity and assignment.
- Filter incidents by service, severity and status.
- Maintain an incident event timeline.

### 5. Deployment–Incident Correlation
- Link deployments to incidents.
- Remove deployment associations.
- View deployments associated with an incident.
- View incidents associated with a deployment.
- Validate service relationships and access permissions.

### 6. Incident Timeline
- Record incident creation.
- Track status and severity changes.
- Record assignment changes.
- Record deployment linking and unlinking.
- Maintain an append-only event history.

### 7. Postmortems and Corrective Actions
- Create postmortems for resolved or closed incidents.
- Document impact, root cause, contributing factors, resolution and lessons learned.
- Manage postmortem review and publication lifecycle.
- Create and assign corrective actions.
- Track action priority, due dates and completion status.

### 8. Operational Dashboard
- View registered services and their operational status.
- Monitor deployment and incident counts.
- View recent deployments and active incidents.
- Track postmortem activity.
- Display information retrieved from backend APIs rather than fabricated dashboard metrics.

### 9. Settings
- View account information.
- Display assigned role and account status.
- View workspace and application information.

---

## Architecture

Argus follows a frontend–backend architecture with MongoDB as its persistent data store.

```mermaid
flowchart TB
    U[User] --> FE[React Frontend]
    FE --> AUTH[Authentication Context]
    FE --> API[Express REST API]
    AUTH --> API
    API --> MW[Authentication and RBAC Middleware]
    MW --> CTRL[Controllers and Services]
    CTRL --> MODELS[Mongoose Models]
    MODELS --> DB[(MongoDB Atlas)]

    subgraph Frontend
        FE
        AUTH
    end

    subgraph Backend
        API
        MW
        CTRL
        MODELS
    end
```

### Backend organization

```text
backend/
├── src/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── scripts/
│   ├── services/
│   ├── utils/
│   └── validators/
├── test/
├── .env.example
└── package.json
```

### Frontend organization

```text
frontend/
├── src/
│   ├── components/
│   ├── features/
│   │   ├── auth/
│   │   ├── deployments/
│   │   ├── incidents/
│   │   ├── overview/
│   │   ├── postmortems/
│   │   ├── services/
│   │   └── settings/
│   ├── lib/
│   ├── App.jsx
│   └── App.css
├── .env.example
└── package.json
```

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, JavaScript, CSS |
| Routing | React Router 7 |
| Frontend tooling | Vite 8, ESLint |
| Backend | Node.js, Express 5 |
| Database | MongoDB Atlas, Mongoose |
| Authentication | JWT, bcryptjs |
| Validation | express-validator |
| Security | Helmet, express-rate-limit |
| API communication | REST APIs, Fetch API |
| Testing | Node.js built-in test runner |
| Version control | Git and GitHub |

---

## Getting Started

### Prerequisites

- Node.js 22.12 or later.
- npm.
- MongoDB Atlas account or an accessible MongoDB deployment.
- Git.

### 1. Clone the repository

```bash
git clone https://github.com/dishitasharma/argus.git
cd argus
```

### 2. Configure the backend

```bash
cd backend
npm install
```

Create a `.env` file by copying the example:

**Windows PowerShell**
```powershell
Copy-Item .env.example .env
```

**macOS/Linux**
```bash
cp .env.example .env
```

Configure the following variables:

| Variable | Description |
|---|---|
| PORT | Backend server port (default: 5000) |
| NODE_ENV | Application environment |
| MONGODB_URI | MongoDB connection string |
| CLIENT_URL | Frontend origin allowed by CORS |
| JWT_SECRET | Strong, random JWT signing secret |
| JWT_EXPIRES_IN | JWT expiration duration |
| INITIAL_ADMIN_NAME | Initial administrator name |
| INITIAL_ADMIN_EMAIL | Initial administrator email |
| INITIAL_ADMIN_PASSWORD | Initial administrator password |

Use strong, unique credentials. Never commit `.env` or expose database credentials and JWT secrets.

### 3. Start the backend

```bash
npm run dev
```

The backend runs at:

`http://localhost:5000`

Health endpoint:

`http://localhost:5000/api/health`

### 4. Configure the frontend

Open a second terminal:

```bash
cd frontend
npm install
```

Create the frontend environment file.

**Windows PowerShell**
```powershell
Copy-Item .env.example .env
```

**macOS/Linux**
```bash
cp .env.example .env
```

The default configuration is:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

Update this value if your backend runs at a different URL.

### 5. Start the frontend

```bash
npm run dev
```

Open:

`http://localhost:5173`

The frontend communicates with the backend using the configured API base URL.

---

## API Overview

All application API endpoints are prefixed with `/api`.

| Module | Base route | Responsibilities |
|---|---|---|
| Authentication | `/auth` | Registration, login, current user |
| Services | `/services` | Service registry and lifecycle |
| Deployments | `/deployments` | Deployment creation and status |
| Incidents | `/incidents` | Incident lifecycle and assignment |
| Postmortems | `/postmortems` | Incident analysis and publication |
| Corrective Actions | `/corrective-actions` | Remediation task management |

Additional nested routes support service-specific deployments and incidents, incident timelines, and deployment–incident correlation.

All protected endpoints require valid authentication. Authorization and ownership checks are enforced by the backend.

---

## Roles and Permissions

Argus implements three application roles:

| Capability | Admin | Engineer | Viewer |
|---|:---:|:---:|:---:|
| View accessible services | Yes | Yes | Yes |
| Create and manage services | Yes | Yes | No |
| Manage deployments | Yes | Yes | No |
| Create and manage incidents | Yes | Yes | No |
| Link deployments to incidents | Yes | Yes | No |
| View incident timelines | Yes | Yes | Yes |
| Create and edit postmortems | Yes | Yes | No |
| Publish postmortems | Yes | No | No |
| Manage corrective actions | Yes | Yes | No |

Engineers and Viewers are restricted to records within their ownership scope. Administrators have cross-owner access.

**Current scope:** Ownership is user-based through `ownerId`. A full organization and team-based multi-tenant permission model is not implemented.

---

## Testing and Quality Checks

### Backend tests

From the `backend/` directory:

```bash
npm test
```

The backend test suite uses Node.js's built-in test runner.

**Latest verified result:** 178 tests passed, 0 failed.

### Frontend lint

From the `frontend/` directory:

```bash
npm run lint
```

### Frontend production build

```bash
npm run build
```

To preview the production build locally:

```bash
npm run preview
```

**Latest verified result:** Frontend lint and production build passed.

---

## Important Design Decisions

- Ownership is derived on the server rather than trusted from client-submitted data.
- Authorization is enforced at the API level, not just through frontend controls.
- Archived services are excluded from normal active-service listings.
- Deployment and incident associations are maintained through incident records.
- Incident events are append-only.
- Incident mutations and their corresponding timeline events use MongoDB transactions.
- Published postmortem analysis is immutable.
- Corrective actions remain independently manageable after postmortem publication.
- Terminal lifecycle states cannot be reopened through ordinary status transitions.

---

## Current Scope and Limitations

Argus currently focuses on structured operational record management.

It does not currently provide:
- Live infrastructure monitoring.
- Automated alert ingestion.
- Log aggregation or distributed tracing.
- Automated CI/CD pipeline execution.
- Automated deployment or rollback.
- Direct Kubernetes or cloud-provider integrations.
- Organization and team-based multi-tenancy.

Deployment, incident and service records are created and managed through the application.

These capabilities may be considered as future extensions.

---

## Development Documentation

The repository includes a development activity log documenting Code0-assisted development activities, independent implementation work and verification outcomes.

See [`docs/code0-activity-log.md`](docs/code0-activity-log.md).

---

## Future Enhancements

Potential future directions include:

- CI/CD provider integrations.
- Automated deployment event ingestion.
- Infrastructure monitoring and alert integrations.
- Organization and team-based access control.
- Advanced reliability metrics and service-level objectives.
- Notification and escalation workflows.

---

*Argus — See the state of every release.*