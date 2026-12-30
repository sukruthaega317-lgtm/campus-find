# CampusFind — Separated Source Files (HTML / CSS / JS + Java Spring Boot + MongoDB)

Every language is separated into its own folder inside `export/` so you can copy, download, and run CampusFind on any external platform (VS Code, IntelliJ IDEA, Eclipse, or a Java cloud host).

```
export/
├── backend/
│   ├── pom.xml                    # Maven build (Java 17 + Spring Boot 3.3.5 + Spring Data MongoDB + BCrypt)
│   └── src/main/
│       ├── resources/
│       │   └── application.properties
│       └── java/com/campusfind/
│           ├── CampusFindApplication.java
│           ├── model/             # Student.java, Item.java, Message.java, Claim.java, Session.java (@Document)
│           ├── repository/        # MongoRepository interfaces for all 5 collections
│           ├── service/           # MatchingService.java (rule-based smart matching)
│           └── controller/        # CampusFindController.java (/api/* REST endpoints + two-way chatbox)
└── frontend/
    ├── index.html                 # HTML5 structure
    ├── styles.css                 # CSS3 responsive styling
    └── app.js                     # Vanilla JavaScript calling Spring Boot APIs
```

## 1. Run Java Spring Boot Backend (MongoDB)
Set your environment variables (never hardcode database credentials) and run Maven:
```bash
cd export/backend
export MONGODB_URI="mongodb+srv://<user>:<password>@<cluster>/campusfind?retryWrites=true&w=majority"
export MONGODB_DB_NAME="campusfind"
export ADMIN_PASSCODE="your-strong-admin-password"
export CORS_ORIGIN="http://localhost:5500,http://localhost:3000,http://localhost:5173"
mvn spring-boot:run
```
API starts at `http://localhost:8080`. Verify MongoDB connectivity at `GET http://localhost:8080/api/health`.

## 2. Run HTML / CSS / JavaScript Frontend
Serve `export/frontend/` with VS Code Live Server or Python:
```bash
cd export/frontend
python3 -m http.server 5500
```
Open `http://localhost:5500`. If your backend runs on a different host/port (for example, Render, Railway, or Cloud Run — Vercel does not natively run Java Spring Boot), set `window.CAMPUSFIND_API_BASE` before loading `app.js` or update `API_BASE` at the top of `export/frontend/app.js`.

