# TODO - Rework UI Theme (Kinetic Console)

- [x] Update `views/login.ejs` with provided Kinetic Console login CSS/theme while keeping existing EJS error handling and login POST action.
- [x] Update `views/dashboard.ejs` with provided dashboard + finance visual style while preserving:
  - existing ids/classes required by JS (`formUnit`, `formCustomer`, `formFinance`, `.formStart`, `.btnFinish`, `.unit-card`, `.remaining-time`)
  - EJS dynamic data loops for units/customers/finance
  - existing polling/alarm behavior script.
- [ ] Ensure layout is responsive and dark themed.
- [ ] Run a quick syntax check by starting server and ensure pages render.
- [ ] Mark completion.
