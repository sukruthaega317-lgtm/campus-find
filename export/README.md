# CampusFind — Separated Source Files (HTML / CSS / JS + Java Spring Boot + MySQL)

Every language is separated into its own folder inside `export/` so you can copy, download, and run CampusFind on any external platform (VS Code, IntelliJ IDEA, Eclipse, MySQL Workbench, or a cloud server).

```
export/
├── database/
│   └── schema.sql                 # MySQL 8+ schema (students, items, messages, claims, sessions)
├── backend/
│   ├── pom.xml                    # Maven build (Java 17 + Spring Boot 3.3 + MySQL + BCrypt)
│   └── src/main/
│       ├── resources/
│       │   └── application.properties
│       └── java/com/campusfind/
│           ├── CampusFindApplication.java
│           ├── model/             # Student.java, Item.java, Message.java, Claim.java, Session.java
│           ├── repository/        # JPA repositories for all 5 tables
│           ├── service/           # MatchingService.java (rule-based smart matching)
│           └── controller/        # CampusFindController.java (all REST APIs + two-way chatbox)
└── frontend/
    ├── index.html                 # HTML5 structure
    ├── styles.css                 # CSS3 responsive styling
    └── app.js                     # Vanilla JavaScript calling Spring Boot APIs
```

## 1. Setup MySQL Database
Run `export/database/schema.sql` in MySQL Workbench or the CLI:
```bash
mysql -u root -p < export/database/schema.sql
```
The database starts completely empty with zero pre-seeded item reports.

## 2. Run Java Spring Boot Backend
Set your environment variables (never hardcode passwords) and run Maven:
```bash
cd export/backend
export DB_URL="jdbc:mysql://localhost:3306/campusfind?useSSL=false&serverTimezone=UTC"
export DB_USER="root"
export DB_PASS="your-mysql-password"
export ADMIN_PASSCODE="your-strong-admin-password"
export CORS_ORIGIN="http://localhost:5500"
mvn spring-boot:run
```
API starts at `http://localhost:8080`.

## 3. Run HTML / CSS / JavaScript Frontend
Serve `export/frontend/` with VS Code Live Server or Python:
```bash
cd export/frontend
python3 -m http.server 5500
```
Open `http://localhost:5500`. If your backend runs on a different host/port, update `API_BASE` at the top of `export/frontend/app.js`.
