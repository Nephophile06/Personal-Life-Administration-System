# Puffy Main Backend API (Java / Jakarta Servlet + Oracle JDBC)

Pure Java 17+ / Jakarta Servlet 6.0 (Tomcat 10.1) + Oracle JDBC (`ojdbc11.jar`) backend implementing the endpoints marked in `pla-frontend/assets/js/api.js` against the `c##puffy_admin` Oracle 21c XE schema.

## Structure
- `src/com/puffy/util/DBConnection.java` — Oracle JDBC connection factory (`jdbc:oracle:thin:@localhost:1521/XE`, `c##puffy_admin` / `puffy`)
- `src/com/puffy/util/JsonUtil.java` — Zero-dependency JSON parser/serializer & HTTP response helpers
- `src/com/puffy/util/CorsFilter.java` — CORS filter for `/api/*` + user resolution
- `src/com/puffy/dao/` — `TaskDAO`, `BillDAO`, `TransactionDAO`, `BudgetDAO`, `HabitDAO`, `PlanDAO`
- `src/com/puffy/servlet/` — `HealthServlet`, `TaskServlet`, `BillServlet`, `TransactionServlet`, `BudgetServlet`, `HabitServlet`, `PlanServlet`

## Endpoints
- `GET /api/health`
- `GET/POST /api/tasks`, `GET/PUT/PATCH/DELETE /api/tasks/:id`, `PUT /api/tasks/reorder`
- `GET/POST /api/bills`, `PUT/DELETE /api/bills/:id`, `GET/POST /api/bills/:id/payments` (calls `sp_mark_bill_paid`)
- `GET /api/transactions?month=YYYY-MM`, `GET /api/transactions/range`, `GET/POST /api/expenses`, `PUT/DELETE /api/expenses/:id`, `GET /api/expenses/trend`, `GET /api/income?month=YYYY-MM`
- `GET /api/budgets?month=YYYY-MM`, `PUT /api/budgets/:month/:category`, `DELETE /api/budgets/:id`, `GET /api/money/overview?month=YYYY-MM`
- `GET/POST /api/habits`, `GET/PUT/DELETE /api/habits/:id`, `PUT /api/habits/:id/checkins/:date`
- `GET /api/plan?date=`, `GET /api/plan/today`, `POST /api/plan/generate`, `POST /api/plan/:date/accept`, `POST /api/plan/:date/reject`, `PUT /api/plan/:date/blocks` (also `/api/plans/*`)

## Build & Deploy (Tomcat 10.1)
```powershell
powershell -ExecutionPolicy Bypass -File puffy-backend\build.ps1
```
Deploy `puffy-backend/dist/puffy-api.war` into `C:\Program Files\Apache Software Foundation\Tomcat 10.1\webapps\`.
