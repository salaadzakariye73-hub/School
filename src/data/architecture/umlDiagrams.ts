import type { UmlDiagramDefinition } from './types';

export const UML_DIAGRAMS: UmlDiagramDefinition[] = [
  // ============================================================================
  // 1. USE CASE DIAGRAM
  // ============================================================================
  {
    id: 'use-case-complete',
    section: 'useCase',
    title: 'System Use Case Diagram',
    subtitle: 'All 5 verified actors, role boundaries, and UML <<include>> / <<extend>> relationships',
    description:
      'Represents every verified actor and interactive capability present in the existing Dugsiga SMS source code. The database defines five roles in server/models/User.ts: admin (School Admin), teacher, student, parent, and accountant. A separate Super Admin role does not exist; School Admin holds full administrative authority.',
    verifiedSources: [
      'server/models/User.ts',
      'server/middleware/auth.ts',
      'src/components/layout/AppShell.tsx',
      'server/routes/*.ts',
    ],
    highlights: [
      'All authenticated use cases <<include>> JWT Verification (authenticateJWT) and active account validation.',
      'No public self-registration exists; initial Admin setup locks permanently after the first user is created.',
      'Parent and Student portals are strictly scoped to linked studentRef / childrenRefs records.',
      'Teachers can submit and lock attendance per class/date; unlocking requires School Admin authority.',
      'Public live QR check-in operates via short-lived session token and device-bound HttpOnly cookie.',
    ],
    legend: [
      { symbol: '──', label: 'Association', meaning: 'Actor interacts directly with the system use case' },
      { symbol: '-.-> «include»', label: 'Include', meaning: 'Mandatory shared step executed as part of the base use case' },
      { symbol: '-.-> «extend»', label: 'Extend', meaning: 'Optional or conditional extension triggered under specific rules' },
    ],
    mermaidCode: `flowchart LR
  subgraph Actors["Verified System Actors (User.role)"]
    direction TB
    Admin(["School Admin<br/>(role: admin)"])
    Teacher(["Teacher<br/>(role: teacher)"])
    Accountant(["Accountant<br/>(role: accountant)"])
    Student(["Student<br/>(role: student)"])
    Parent(["Parent<br/>(role: parent)"])
  end

  subgraph System["Dugsiga SMS — Application Boundary"]
    direction TB

    subgraph AuthSec["Authentication & Account"]
      UC_Login(("Sign In & JWT<br/>Authentication"))
      UC_Setup(("Initial Admin<br/>First-Run Setup"))
      UC_Profile(("Manage Own Profile<br/>& Change Password"))
      UC_JWT(("Verify JWT & Role<br/>Middleware"))
    end

    subgraph AdminOps["Administration & Configuration"]
      UC_Users(("Manage User Accounts<br/>& Role Links"))
      UC_Settings(("Configure School,<br/>Currency & Grading"))
      UC_Years(("Manage Academic Years<br/>& Promote Students"))
      UC_Backup(("Export & Restore<br/>JSON Backup"))
      UC_IdCards(("Print ID Cards<br/>& Certificates"))
      UC_Announce(("Post / Delete<br/>Announcements"))
    end

    subgraph Academics["Academics & Enrollment"]
      UC_Students(("Student Admission<br/>& CRUD / Search"))
      UC_Teachers(("Teacher Management<br/>& Assignments"))
      UC_Classes(("Classes & Subjects<br/>Management"))
      UC_Timetable(("Timetable Management<br/>(Sat–Wed)"))
      UC_Homework(("Homework Assignments<br/>& Tracking"))
      UC_ExcelImport(("Bulk Excel / CSV<br/>Import & Validation"))
    end

    subgraph AttendanceMod["Attendance Management"]
      UC_ManualAtt(("Mark & Lock<br/>Class Attendance"))
      UC_UnlockAtt(("Unlock Submitted<br/>Attendance"))
      UC_QrHost(("Launch Live QR<br/>Check-in Session"))
      UC_QrSelf(("Self Check-In via<br/>QR / Short Code"))
      UC_ScanId(("Scan Student ID<br/>Barcode / QR"))
    end

    subgraph ExamMod["Examination & Grading"]
      UC_ExamCrud(("Create Examinations<br/>& Schedules"))
      UC_Marks(("Enter & Update<br/>Exam Marks"))
      UC_Results(("View Results & Print<br/>Report Cards"))
    end

    subgraph FinanceMod["Fees, Payments & SMS"]
      UC_Fees(("Track Fee Balances<br/>& Record Payments"))
      UC_Receipt(("Print Official<br/>Payment Receipt"))
      UC_Expenses(("Record & Track<br/>School Expenses"))
      UC_Sms(("Automated & Manual<br/>SMS Fee Reminders"))
    end

    subgraph ReportingMod["Reports & Portals"]
      UC_Reports(("Generate Reports &<br/>Export CSV / Print"))
      UC_StudentPortal(("Student Portal<br/>(Profile, Marks, Fees)"))
      UC_ParentPortal(("Parent Portal<br/>(Linked Children Data)"))
      UC_ViewNotices(("View Role-Targeted<br/>Announcements"))
    end
  end

  %% Actor associations
  Admin --> UC_Setup
  Admin --> UC_Login
  Admin --> UC_Profile
  Admin --> UC_Users
  Admin --> UC_Settings
  Admin --> UC_Years
  Admin --> UC_Backup
  Admin --> UC_IdCards
  Admin --> UC_Announce
  Admin --> UC_Students
  Admin --> UC_Teachers
  Admin --> UC_Classes
  Admin --> UC_Timetable
  Admin --> UC_Homework
  Admin --> UC_ManualAtt
  Admin --> UC_UnlockAtt
  Admin --> UC_QrHost
  Admin --> UC_ScanId
  Admin --> UC_ExamCrud
  Admin --> UC_Marks
  Admin --> UC_Results
  Admin --> UC_Fees
  Admin --> UC_Expenses
  Admin --> UC_Sms
  Admin --> UC_Reports
  Admin --> UC_ExcelImport

  Teacher --> UC_Login
  Teacher --> UC_Profile
  Teacher --> UC_Students
  Teacher --> UC_Classes
  Teacher --> UC_Timetable
  Teacher --> UC_Homework
  Teacher --> UC_ManualAtt
  Teacher --> UC_QrHost
  Teacher --> UC_ScanId
  Teacher --> UC_Marks
  Teacher --> UC_Results
  Teacher --> UC_Reports
  Teacher --> UC_ViewNotices

  Accountant --> UC_Login
  Accountant --> UC_Profile
  Accountant --> UC_Students
  Accountant --> UC_Fees
  Accountant --> UC_Expenses
  Accountant --> UC_Sms
  Accountant --> UC_Reports
  Accountant --> UC_ViewNotices

  Student --> UC_Login
  Student --> UC_Profile
  Student --> UC_StudentPortal
  Student --> UC_Timetable
  Student --> UC_Homework
  Student --> UC_QrSelf
  Student --> UC_ViewNotices

  Parent --> UC_Login
  Parent --> UC_Profile
  Parent --> UC_ParentPortal
  Parent --> UC_ViewNotices

  %% UML <<include>> and <<extend>> relationships
  UC_Students -.->|«include»| UC_JWT
  UC_ManualAtt -.->|«include»| UC_JWT
  UC_Fees -.->|«include»| UC_JWT
  UC_Marks -.->|«include»| UC_JWT
  UC_Reports -.->|«include»| UC_JWT
  UC_StudentPortal -.->|«include»| UC_JWT
  UC_ParentPortal -.->|«include»| UC_JWT

  UC_Receipt -.->|«extend»| UC_Fees
  UC_UnlockAtt -.->|«extend»| UC_ManualAtt
  UC_ExcelImport -.->|«extend»| UC_Students
  UC_ExcelImport -.->|«extend»| UC_Classes
  UC_ExcelImport -.->|«extend»| UC_Teachers
  UC_ExcelImport -.->|«extend»| UC_Timetable
  UC_ExcelImport -.->|«extend»| UC_Marks
  UC_ExcelImport -.->|«extend»| UC_ExamCrud
  UC_QrSelf -.->|«extend»| UC_QrHost

  classDef actor fill:#eef2ff,stroke:#4f46e5,stroke-width:1.5px,color:#1e293b;
  classDef core fill:#f8fafc,stroke:#64748b,stroke-width:1px,color:#0f172a;
  class Admin,Teacher,Accountant,Student,Parent actor;`,
  },

  // ============================================================================
  // 2. CLASS DIAGRAMS — MONGODB COMPATIBLE (3 clear focused views)
  // ============================================================================
  {
    id: 'class-core-academic',
    section: 'classDiagram',
    title: 'Class Diagram — Core Auth & Academics',
    subtitle: 'User, Student, Teacher, Classroom, AcademicYear, Timetable, Homework',
    description:
      'MongoDB-compatible UML Class Diagram covering identity, enrollment, classroom assignment, and scheduling collections. Subjects are stored as embedded string arrays inside Classroom and Teacher (not a separate collection). Parents are represented as User documents with role="parent" and childrenRefs[].',
    verifiedSources: [
      'server/models/User.ts',
      'server/models/Student.ts',
      'server/models/Teacher.ts',
      'server/models/Classroom.ts',
      'server/models/AcademicYear.ts',
      'server/models/Timetable.ts',
      'server/models/Homework.ts',
    ],
    highlights: [
      'ObjectId references connect separate collections (populated on read with Mongoose .populate()).',
      'IPromotionRecord and ITerm are embedded subdocuments stored directly inside parent documents.',
      'Timetable enforces unique compound index on (classId, dayOfWeek, periodNumber) across Sat–Wed.',
      'Classroom.subjects and Teacher.assignedSubjects are embedded string[] arrays for zero-join reads.',
    ],
    legend: [
      { symbol: '──> ref', label: 'Referenced ObjectId', meaning: 'Cross-collection reference via Schema.Types.ObjectId (not SQL FK)' },
      { symbol: '*── embedded', label: 'Embedded Document', meaning: 'Composition: subdocument array stored directly inside parent JSON document' },
      { symbol: '1 / 0..* / *', label: 'Cardinality', meaning: 'Exact relationship multiplicity enforced by schema & route logic' },
    ],
    mermaidCode: `classDiagram
  class User {
    +ObjectId _id
    +String name
    +String? username "unique, sparse"
    +String? email "unique, sparse"
    +String passwordHash "bcrypt(12)"
    +UserRole role "admin|teacher|student|parent|accountant"
    +ObjectId? teacherRef "ref Teacher"
    +ObjectId? studentRef "ref Student"
    +ObjectId[] childrenRefs "ref Student"
    +Boolean active
    +Date createdAt
    +Date updatedAt
  }

  class Teacher {
    +ObjectId _id
    +String teacherId "unique"
    +String fullName
    +String phone
    +String email "lowercase"
    +String[] assignedSubjects "embedded"
    +ObjectId[] assignedClasses "ref Classroom"
    +String status "Active|Inactive"
    +String? photoUrl
  }

  class Classroom {
    +ObjectId _id
    +String name "unique w/ academicYear"
    +String academicYear
    +ObjectId? classTeacherId "ref Teacher"
    +String[] subjects "embedded"
    +Number tuitionFee "min 0"
  }

  class Student {
    +ObjectId _id
    +String studentId "unique (01..1000+)"
    +String fullName
    +String gender "Male|Female"
    +String dateOfBirth
    +String parentName
    +String parentPhone
    +String? address
    +ObjectId classId "ref Classroom"
    +String academicYear
    +String admissionDate
    +String status "Active|Inactive|Graduated|Transferred"
    +Number? customFeeOverride
    +String? feeDueDate
    +String? photoUrl
    +PromotionRecord[] promotionHistory "embedded"
  }

  class PromotionRecord {
    <<embedded>>
    +String fromYear
    +String fromClassName
    +String toYear
    +String toClassName
    +String promotedAt
  }

  class AcademicYear {
    +ObjectId _id
    +String name "unique"
    +Boolean isCurrent
    +String status "Active|Archived"
    +Term[] terms "embedded"
  }

  class Term {
    <<embedded>>
    +String name
    +String startDate
    +String endDate
    +Boolean isCurrent
  }

  class Timetable {
    +ObjectId _id
    +ObjectId classId "ref Classroom"
    +SchoolDay dayOfWeek "Sat|Sun|Mon|Tue|Wed"
    +Number periodNumber "1..10"
    +String startTime
    +String endTime
    +String subject
    +ObjectId? teacherId "ref Teacher"
    +String room
  }

  class Homework {
    +ObjectId _id
    +ObjectId classId "ref Classroom"
    +String subject
    +String title
    +String description
    +String dueDate
    +String status "Assigned|Completed|Reviewed"
    +ObjectId assignedBy "ref User"
    +String assignedByName
  }

  User "0..1" --> "0..1" Teacher : teacherRef (ObjectId)
  User "0..1" --> "0..1" Student : studentRef (ObjectId)
  User "0..*" --> "0..*" Student : childrenRefs (ObjectId[])
  Teacher "0..*" --> "0..*" Classroom : assignedClasses (many-to-many ref)
  Classroom "0..*" --> "0..1" Teacher : classTeacherId (ObjectId)
  Student "*" --> "1" Classroom : classId (ObjectId)
  Student "1" *-- "0..*" PromotionRecord : embedded promotionHistory
  AcademicYear "1" *-- "0..*" Term : embedded terms
  Timetable "*" --> "1" Classroom : classId (ObjectId)
  Timetable "*" --> "0..1" Teacher : teacherId (ObjectId)
  Homework "*" --> "1" Classroom : classId (ObjectId)
  Homework "*" --> "1" User : assignedBy (ObjectId)`,
  },
  {
    id: 'class-assessment-attendance',
    section: 'classDiagram',
    title: 'Class Diagram — Attendance & Examinations',
    subtitle: 'Attendance, AttendanceQrSession, Examination, ExamSchedule, ExamResult',
    description:
      'Models daily class attendance sheets (with embedded student records and teacher submission locking), live QR classroom check-in sessions (with embedded device-bound check-in logs), and the three-collection examination architecture.',
    verifiedSources: [
      'server/models/Attendance.ts',
      'server/models/AttendanceQrSession.ts',
      'server/models/Examination.ts',
      'server/models/ExamSchedule.ts',
      'server/models/ExamResult.ts',
    ],
    highlights: [
      'Attendance embeds one AttendanceRecord per student inside a single (classId, date) document.',
      'AttendanceQrSession embeds AttendanceQrCheckin with deviceId + SHA-256 cookieTokenHash for 1-device-1-student lock.',
      'ExamResult embeds StudentMark[] per (examName, classId, subject) for fast class sheet loading.',
      'ExamSchedule links Examination, Classroom, and Teacher (invigilatorId) with unique (examinationId, classId, subject).',
    ],
    legend: [
      { symbol: '──> ref', label: 'Referenced ObjectId', meaning: 'Document linked via MongoDB ObjectId reference' },
      { symbol: '*── embedded', label: 'Embedded Document', meaning: 'Nested array stored atomically inside the parent document' },
      { symbol: 'unique idx', label: 'Compound Index', meaning: 'Uniqueness enforced at the MongoDB index level' },
    ],
    mermaidCode: `classDiagram
  class Attendance {
    +ObjectId _id
    +ObjectId classId "ref Classroom"
    +String date "YYYY-MM-DD"
    +AttendanceRecord[] records "embedded"
    +ObjectId recordedBy "ref User"
    +Boolean lockedForTeacher
    +Date? submittedAt
  }

  class AttendanceRecord {
    <<embedded>>
    +ObjectId studentId "ref Student"
    +String status "Present|Absent|Late|Excused"
    +String? note
  }

  class AttendanceQrSession {
    +ObjectId _id
    +String token "unique"
    +String shortCode "uppercase, indexed"
    +ObjectId classId "ref Classroom"
    +String date "YYYY-MM-DD"
    +String statusToMark "Present|Late"
    +Boolean active
    +Date expiresAt
    +ObjectId createdBy "ref User"
    +String createdByName
    +AttendanceQrCheckin[] checkins "embedded"
  }

  class AttendanceQrCheckin {
    <<embedded>>
    +ObjectId studentId "ref Student"
    +String studentCode
    +String fullName
    +String deviceId
    +String cookieTokenHash
    +Date checkedInAt
  }

  class Examination {
    +ObjectId _id
    +String name
    +String academicYear
    +String term
    +String startDate
    +String endDate
    +Number totalDays "min 1"
    +String description
    +String status "Upcoming|Ongoing|Completed"
    +ObjectId? createdBy "ref User"
  }

  class ExamSchedule {
    +ObjectId _id
    +ObjectId examinationId "ref Examination"
    +ObjectId classId "ref Classroom"
    +String subject
    +String examDate
    +String dayOfWeek
    +String startTime
    +String endTime
    +Number durationMinutes
    +ObjectId invigilatorId "ref Teacher"
    +String room
    +String notes
  }

  class ExamResult {
    +ObjectId _id
    +ObjectId? examinationId "ref Examination"
    +String examName
    +String academicYear
    +String? term
    +ObjectId classId "ref Classroom"
    +String subject
    +Number maxMarks "default 100"
    +StudentMark[] marks "embedded"
    +ObjectId recordedBy "ref User"
  }

  class StudentMark {
    <<embedded>>
    +ObjectId studentId "ref Student"
    +Number score "min 0"
  }

  Attendance "1" *-- "0..*" AttendanceRecord : embedded records
  AttendanceQrSession "1" *-- "0..*" AttendanceQrCheckin : embedded checkins
  ExamResult "1" *-- "0..*" StudentMark : embedded marks
  ExamSchedule "*" --> "1" Examination : examinationId
  ExamResult "*" --> "0..1" Examination : examinationId
  Attendance "*" --> "1" Classroom : classId
  AttendanceQrSession "*" --> "1" Classroom : classId
  ExamSchedule "*" --> "1" Classroom : classId
  ExamResult "*" --> "1" Classroom : classId
  ExamSchedule "*" --> "1" Teacher : invigilatorId
  Attendance "*" --> "1" User : recordedBy
  AttendanceQrSession "*" --> "1" User : createdBy
  ExamResult "*" --> "1" User : recordedBy`,
  },
  {
    id: 'class-finance-sms-system',
    section: 'classDiagram',
    title: 'Class Diagram — Finance, SMS & System Config',
    subtitle: 'FeePayment, Expense, Announcement, SchoolSettings, SmsAutomationSettings, SmsNotificationLog',
    description:
      'Models financial ledger entries (FeePayment receipts and Expense outflows), role-targeted Announcements, singleton SchoolSettings with embedded grading rules, and automated SMS reminder settings and delivery logs.',
    verifiedSources: [
      'server/models/FeePayment.ts',
      'server/models/Expense.ts',
      'server/models/Announcement.ts',
      'server/models/SchoolSettings.ts',
      'server/models/SmsAutomationSettings.ts',
      'server/models/SmsNotificationLog.ts',
    ],
    highlights: [
      'SchoolSettings and SmsAutomationSettings act as singleton configuration collections fetched via getOrCreate helpers.',
      'FeePayment stores immutable receiptNumber (unique) and denormalized recordedByName for auditability.',
      'SmsNotificationLog snapshots studentName, parentName, balanceAmount, and message for historical accuracy.',
      'PaymentMethod enum is shared across FeePayment and Expense: Cash, EVC Plus, Zaad, Sahal, Bank Transfer.',
    ],
    legend: [
      { symbol: '──> ref', label: 'Referenced ObjectId', meaning: 'MongoDB ObjectId reference across collections' },
      { symbol: '*── embedded', label: 'Embedded Document', meaning: 'Subdocument array embedded inside parent configuration' },
      { symbol: 'singleton', label: 'Singleton Collection', meaning: 'Intended to contain one active configuration document' },
    ],
    mermaidCode: `classDiagram
  class FeePayment {
    +ObjectId _id
    +String receiptNumber "unique"
    +ObjectId studentId "ref Student"
    +ObjectId classId "ref Classroom"
    +String academicYear
    +Number amount "min 0.01"
    +String paymentDate
    +PaymentMethod paymentMethod
    +String notes
    +ObjectId recordedBy "ref User"
    +String recordedByName
  }

  class Expense {
    +ObjectId _id
    +String title
    +ExpenseCategory category "Salaries|Utilities|Supplies|Maintenance|Rent|Other"
    +Number amount "min 0.01"
    +String expenseDate
    +PaymentMethod paymentMethod
    +String notes
    +ObjectId recordedBy "ref User"
    +String recordedByName
  }

  class Announcement {
    +ObjectId _id
    +String title
    +String content
    +String category "Notice|Holiday|Exam|Update"
    +String targetRole "all|student|teacher|parent|accountant|class"
    +ObjectId? targetClassId "ref Classroom"
    +String? eventDate
    +String authorName
    +ObjectId createdBy "ref User"
  }

  class SchoolSettings {
    <<singleton>>
    +ObjectId _id
    +String schoolName
    +String schoolAddress
    +String schoolPhone
    +String? schoolLogoUrl
    +String academicYear
    +String currencyCode "default USD"
    +String currencySymbol "default $"
    +GradeRule[] gradingScale "embedded"
  }

  class GradeRule {
    <<embedded>>
    +String grade
    +Number minPercent "0..100"
    +String remarkEn
    +String remarkSo
  }

  class SmsAutomationSettings {
    <<singleton>>
    +ObjectId _id
    +Boolean enabled
    +String feeDueDate "YYYY-MM-DD"
    +Number remindDaysBeforeDue "0..30"
    +Number repeatEveryDays "1..60"
    +Number runAtHour "0..23 UTC"
    +Boolean sendDueReminders
    +Boolean sendOverdueReminders
    +String defaultLanguage "en|so"
    +String dueTemplateEn
    +String dueTemplateSo
    +String overdueTemplateEn
    +String overdueTemplateSo
    +Date? lastAutoRunAt
    +String lastAutoRunSummary
  }

  class SmsNotificationLog {
    +ObjectId _id
    +ObjectId studentId "ref Student"
    +String studentCode
    +String studentName
    +String className
    +String parentName
    +String recipientPhone
    +String reminderType "due|overdue|manual"
    +String dueDate
    +Number balanceAmount
    +String currencyCode
    +String message
    +String language "en|so"
    +String triggerSource "auto_scheduler|manual_batch|manual_single"
    +String provider "twilio|africastalking|webhook|simulator"
    +String providerMessageId
    +String status "sent|simulated|failed|skipped"
    +String errorMessage
    +ObjectId? triggeredBy "ref User"
    +String triggeredByName
    +Date sentAt
  }

  SchoolSettings "1" *-- "1..*" GradeRule : embedded gradingScale
  FeePayment "*" --> "1" Student : studentId
  FeePayment "*" --> "1" Classroom : classId
  FeePayment "*" --> "1" User : recordedBy
  Expense "*" --> "1" User : recordedBy
  Announcement "*" --> "0..1" Classroom : targetClassId
  Announcement "*" --> "1" User : createdBy
  SmsNotificationLog "*" --> "1" Student : studentId
  SmsNotificationLog "*" --> "0..1" User : triggeredBy`,
  },

  // ============================================================================
  // 3. SEQUENCE DIAGRAMS (6 separate diagrams)
  // ============================================================================
  {
    id: 'seq-login',
    section: 'sequence',
    title: '1. Login & Authentication',
    subtitle: 'POST /api/auth/login with role-tab verification, bcrypt check, and in-memory JWT',
    description:
      'Traces how a user signs in using username, email, or Student ID (matched via Student.studentId fallback). On success, Express signs a 12-hour JWT stored strictly in JS memory inside src/utils/api.ts rather than localStorage.',
    verifiedSources: [
      'src/pages/LoginPage.tsx',
      'src/context/AuthContext.tsx',
      'src/utils/api.ts',
      'server/routes/auth.ts',
      'server/middleware/auth.ts',
    ],
    highlights: [
      'Checks expectedRole tab mismatch (HTTP 403) before password comparison.',
      'Rejects deactivated accounts (user.active === false) with HTTP 403.',
      'Uses bcrypt.compare against cost-12 passwordHash.',
      'Stores JWT only in memory (inMemoryToken) to protect against XSS token theft.',
    ],
    legend: [
      { symbol: '──>>', label: 'Request / Call', meaning: 'Synchronous request or invocation' },
      { symbol: '-->>', label: 'Response', meaning: 'Return payload or HTTP JSON status' },
      { symbol: 'alt / else', label: 'Conditional Branch', meaning: 'Validation or error response path' },
    ],
    mermaidCode: `sequenceDiagram
  autonumber
  actor U as User
  participant FE as LoginPage / AuthContext
  participant API as Express /api/auth/login
  participant DBMW as requireDb Middleware
  participant DB as MongoDB Atlas

  U->>FE: Select role tab, enter identifier & password
  FE->>API: POST /api/auth/login { identifier, password, expectedRole }
  API->>DBMW: Check MONGODB_URI & connection state
  alt DB not connected
    DBMW-->>API: connectDB() fails
    API-->>FE: 503 DB_NOT_CONFIGURED / DB_DISCONNECTED
    FE-->>U: Show DB connection error banner
  else DB connected
    DBMW-->>API: next()
    API->>DB: User.findOne({ $or: [email, username] })
    opt Not found by email/username
      API->>DB: Student.findOne({ studentId: regex })
      DB-->>API: matchedStudent._id
      API->>DB: User.findOne({ studentRef: matchedStudent._id })
    end
    DB-->>API: User doc (or null)
    alt User missing or password invalid
      API-->>FE: 401 Invalid credentials
      FE-->>U: Display error alert
    else Role tab mismatch
      API-->>FE: 403 Account does not match selected portal
      FE-->>U: Prompt to select correct role tab
    else User inactive
      API-->>FE: 403 Account deactivated by School Admin
      FE-->>U: Display deactivation error
    else Valid credentials & active
      API->>API: bcrypt.compare(password, user.passwordHash)
      API->>DB: getOrCreateSettings()
      DB-->>API: SchoolSettings
      API->>API: jwt.sign({ userId, role }, jwtSecret, 12h)
      API-->>FE: 200 { token, user, settings }
      FE->>FE: setAuthToken(token) in memory, setUser(), setSettings()
      FE-->>U: Render role-scoped AppShell & Dashboard
    end
  end`,
  },
  {
    id: 'seq-student-registration',
    section: 'sequence',
    title: '2. Student Registration',
    subtitle: 'POST /api/students with sequential 01–1000+ Student ID generation and validation',
    description:
      'Illustrates Admin-only student admission. When studentId is blank, getNextSequentialStudentIdFromDb() computes the next zero-padded sequential ID (01, 02, ... 1000+). Duplicate key error 11000 returns HTTP 409.',
    verifiedSources: [
      'src/pages/StudentsPage.tsx',
      'server/routes/students.ts',
      'server/utils/studentIdHelper.ts',
      'server/models/Student.ts',
      'server/models/Classroom.ts',
    ],
    highlights: [
      'Protected by authenticateJWT + requireRoles("admin").',
      'Verifies selected Classroom exists before inserting Student.',
      'Validates photoUrl starts strictly with data:image/ or https://.',
      'Handles MongoDB duplicate key code 11000 gracefully with HTTP 409.',
    ],
    legend: [
      { symbol: '──>>', label: 'Request / Call', meaning: 'HTTP or Mongoose operation' },
      { symbol: '-->>', label: 'Response', meaning: 'Returned JSON or populated document' },
      { symbol: 'alt / else', label: 'Validation Branch', meaning: 'Authorization, validation, or duplicate error path' },
    ],
    mermaidCode: `sequenceDiagram
  autonumber
  actor A as School Admin
  participant FE as StudentsPage (Modal)
  participant API as POST /api/students
  participant MW as authenticateJWT + requireRoles('admin')
  participant Helper as studentIdHelper
  participant DB as MongoDB Atlas

  A->>FE: Fill student form & click Save
  FE->>API: POST /api/students (Bearer JWT + student JSON)
  API->>MW: Verify JWT, active user, role === 'admin'
  alt Invalid token or non-admin
    MW-->>FE: 401 / 403 Unauthorized
    FE-->>A: Show permission error
  else Authorized
    MW-->>API: req.user attached
    opt studentId left blank
      API->>Helper: getNextSequentialStudentIdFromDb()
      Helper->>DB: Query existing studentId values
      DB-->>Helper: Max numeric ID
      Helper-->>API: Next ID (e.g. "01", "42", "1001")
    end
    API->>API: Validate required fields, gender, classId, photoUrl
    alt Missing or invalid field
      API-->>FE: 400 All student fields are required / Invalid class
      FE-->>A: Highlight error message
    else Valid payload
      API->>DB: Classroom.findById(classId)
      alt Classroom not found
        DB-->>API: null
        API-->>FE: 404 Selected class does not exist
        FE-->>A: Display error
      else Classroom verified
        DB-->>API: Classroom doc
        API->>DB: Student.create({ studentId, ... })
        alt Duplicate studentId (code 11000)
          DB-->>API: E11000 Duplicate Key
          API-->>FE: 409 Student ID already exists
          FE-->>A: Ask admin to pick another ID
        else Inserted
          DB-->>API: Created Student doc
          API->>DB: Student.findById(id).populate('classId')
          DB-->>API: Populated Student
          API-->>FE: 201 Created { student }
          FE->>FE: Refresh student table & close modal
          FE-->>A: Show updated student list
        end
      end
    end
  end`,
  },
  {
    id: 'seq-attendance',
    section: 'sequence',
    title: '3. Student Attendance',
    subtitle: 'Manual sheet submission with teacher lock + Live QR classroom check-in',
    description:
      'Captures the two core attendance flows: (A) staff manual roll-call via PUT /api/attendance (which sets lockedForTeacher=true for teachers), and (B) student self-check-in via public /api/checkin with signed device cookie enforcement.',
    verifiedSources: [
      'src/pages/AttendancePage.tsx',
      'src/components/attendance/ScanAttendanceTab.tsx',
      'src/pages/StudentCheckinPage.tsx',
      'server/routes/attendance.ts',
      'server/routes/attendanceQrPublic.ts',
    ],
    highlights: [
      'Teachers can only submit attendance for assigned classes (getTeacherAssignedClassIds).',
      'Once submitted by a teacher, Attendance.lockedForTeacher=true blocks further teacher views/edits.',
      'School Admin can reopen a locked sheet via PATCH /api/attendance/unlock.',
      'QR self-check-in checks both client deviceId and HttpOnly HMAC-signed cookie to prevent proxy check-ins.',
    ],
    legend: [
      { symbol: '──>>', label: 'Request / Call', meaning: 'Client or server action' },
      { symbol: '-->>', label: 'Response', meaning: 'Confirmation or rejection status' },
      { symbol: 'rect', label: 'Workflow Phase', meaning: 'Manual Sheet vs Live QR Check-In' },
    ],
    mermaidCode: `sequenceDiagram
  autonumber
  actor T as Teacher / Admin
  actor S as Student (Phone)
  participant FE as AttendancePage / CheckinPage
  participant API as /api/attendance & /api/checkin
  participant MW as auth / cookie verification
  participant DB as MongoDB Atlas

  rect rgb(238, 242, 255)
    Note over T,DB: Flow A — Manual Roll-Call Submission (PUT /api/attendance)
    T->>FE: Mark Present/Absent/Late/Excused & click Save
    FE->>API: PUT /api/attendance { classId, date, records[] }
    API->>MW: Verify JWT & role (admin | teacher)
    alt Teacher not assigned to class or sheet locked
      MW-->>API: 403 Denied / Already locked
      API-->>FE: 403 Error message
      FE-->>T: Show locked notice
    else Allowed
      API->>DB: Attendance.findOneAndUpdate({ classId, date }, { ..., lockedForTeacher }, upsert)
      DB-->>API: Saved Attendance doc
      alt Role is teacher
        API-->>FE: 200 { locked: true, submittedAt } (records hidden)
        FE-->>T: Show Submitted & Locked confirmation
      else Role is admin
        API-->>FE: 200 Full saved Attendance doc
        FE-->>T: Keep sheet editable
      end
    end
  end

  rect rgb(236, 253, 245)
    Note over S,DB: Flow B — Live Classroom QR Check-In (POST /api/checkin/:token)
    S->>FE: Scan QR code on classroom screen
    FE->>API: GET /api/checkin/:tokenOrCode (x-device-id + cookie)
    API->>DB: AttendanceQrSession.findOne({ token/shortCode, active: true })
    DB-->>API: Session + class roster
    API-->>FE: 200 Roster & device lock status
    S->>FE: Pick own name & tap Mark Present
    FE->>API: POST /api/checkin/:tokenOrCode { studentId, deviceId }
    API->>MW: Verify HMAC device cookie & checkins.deviceId uniqueness
    alt Device or student already checked in today
      API-->>FE: 409 One device per student / Already checked in
      FE-->>S: Reject duplicate tick
    else Valid first check-in
      API->>DB: Push checkin to AttendanceQrSession & upsert Attendance.records
      DB-->>API: Updated session + attendance
      API-->>FE: 200 + Set-Cookie (HttpOnly, SameSite=None, Partitioned)
      FE-->>S: Show confirmed check-in receipt
    end
  end`,
  },
  {
    id: 'seq-exams',
    section: 'sequence',
    title: '4. Examination & Results',
    subtitle: 'Creating schedules, validating conflicts, recording marks, and generating report cards',
    description:
      'Shows the end-to-end assessment lifecycle across examinations.ts and exams.ts: Admin creates Examinations and conflict-checked ExamSchedules, staff upsert ExamResult.marks[], and report cards compute grades from SchoolSettings.gradingScale.',
    verifiedSources: [
      'src/pages/ExamsPage.tsx',
      'server/routes/examinations.ts',
      'server/routes/exams.ts',
      'server/models/Examination.ts',
      'server/models/ExamSchedule.ts',
      'server/models/ExamResult.ts',
    ],
    highlights: [
      'ExamSchedule uses unique index (examinationId, classId, subject) plus conflict validator for rooms/invigilators.',
      'ExamResult stores all student scores for a subject in one document (marks[] subdocument array).',
      'Report card aggregates all ExamResult records for a student and resolves letter grade & EN/SO remarks.',
    ],
    legend: [
      { symbol: '──>>', label: 'Request / Call', meaning: 'API invocation or DB query' },
      { symbol: '-->>', label: 'Response', meaning: 'JSON payload returned' },
    ],
    mermaidCode: `sequenceDiagram
  autonumber
  actor A as Admin / Teacher
  participant FE as ExamsPage
  participant API as /api/examinations & /api/exams
  participant MW as authenticateJWT + requireRoles
  participant DB as MongoDB Atlas

  A->>FE: Create Examination & schedule slots (Admin)
  FE->>API: POST /api/examinations & PUT /api/examinations/:id/schedules
  API->>MW: Verify JWT & role === 'admin'
  API->>API: Validate date, time range, room & invigilator conflicts
  alt Schedule conflict or invalid data
    API-->>FE: 400 / 409 Conflict details
    FE-->>A: Display conflicting slot warning
  else Valid schedule
    API->>DB: Save Examination & upsert ExamSchedule docs
    DB-->>API: Saved schedules
    API-->>FE: 200 Examination timetable updated
  end

  A->>FE: Enter subject scores & click Save Marks
  FE->>API: PUT /api/exams/marks { examName, classId, subject, maxMarks, marks[] }
  API->>MW: Verify JWT & role ('admin'|'teacher') + assigned class check
  API->>DB: ExamResult.findOneAndUpdate({ examName, classId, subject }, upsert)
  DB-->>API: Saved ExamResult
  API-->>FE: 200 Marks saved

  A->>FE: Open Student Report Card
  FE->>API: GET /api/exams/report-card/:studentId?examName=...
  API->>DB: Fetch Student, ExamResult[], SchoolSettings.gradingScale
  DB-->>API: Student + marks + grading rules
  API->>API: Calculate totals, percentage, grade, EN/SO remark & rank
  API-->>FE: 200 Report card JSON
  FE-->>A: Render printable Report Card view`,
  },
  {
    id: 'seq-fees-payment',
    section: 'sequence',
    title: '5. Fee Payment & Receipt Generation',
    subtitle: 'POST /api/fees/payments recording with EVC Plus/Zaad/Sahal & printable receipt',
    description:
      'Documents how Admin or Accountant roles record student tuition payments, generate a unique receipt number (RCP-YYYY-NNNN-RRRR), persist the FeePayment document, and display a printable receipt.',
    verifiedSources: [
      'src/pages/FeesPage.tsx',
      'server/routes/fees.ts',
      'server/models/FeePayment.ts',
      'server/models/Student.ts',
    ],
    highlights: [
      'Protected by requireRoles("admin", "accountant").',
      'Supports Cash, EVC Plus, Zaad, Sahal, and Bank Transfer payment methods.',
      'Validates amount > 0, valid ObjectId studentId, and strict YYYY-MM-DD paymentDate.',
      'Deleting a payment receipt is restricted exclusively to School Admin.',
    ],
    legend: [
      { symbol: '──>>', label: 'Request / Call', meaning: 'API request or MongoDB query' },
      { symbol: '-->>', label: 'Response', meaning: 'Created receipt or error' },
    ],
    mermaidCode: `sequenceDiagram
  autonumber
  actor F as Admin / Accountant
  participant FE as FeesPage
  participant API as POST /api/fees/payments
  participant MW as authenticateJWT + requireRoles('admin','accountant')
  participant DB as MongoDB Atlas

  F->>FE: Select student, enter amount, method & date
  FE->>API: POST /api/fees/payments { studentId, amount, paymentDate, paymentMethod, notes }
  API->>MW: Verify JWT & role
  alt Unauthorized
    MW-->>FE: 401 / 403 Forbidden
    FE-->>F: Show permission error
  else Authorized
    API->>API: Validate ObjectId, amount > 0, YYYY-MM-DD
    alt Invalid input
      API-->>FE: 400 Valid student, positive amount & date required
      FE-->>F: Show validation error
    else Valid input
      API->>DB: Student.findById(studentId).populate('classId')
      alt Student not found
        DB-->>API: null
        API-->>FE: 404 Student not found
        FE-->>F: Show error message
      else Student found
        DB-->>API: Student + Classroom
        API->>DB: FeePayment.countDocuments()
        DB-->>API: count
        API->>API: Build receiptNumber = RCP-YYYY-NNNN-RRRR
        API->>DB: FeePayment.create({ receiptNumber, amount, recordedBy, ... })
        DB-->>API: Created FeePayment
        API->>DB: FeePayment.findById(id).populate('studentId classId')
        DB-->>API: Populated receipt record
        API-->>FE: 201 Created { receipt }
        FE->>FE: Refresh balances & open printable receipt modal
        FE-->>F: Display official receipt (window.print())
      end
    end
  end`,
  },
  {
    id: 'seq-reports',
    section: 'sequence',
    title: '6. Report Generation',
    subtitle: 'Client-orchestrated aggregation across existing REST APIs with CSV & print export',
    description:
      'There is no dedicated /api/reports endpoint in the codebase. Instead, ReportsPage dynamically calls role-authorized endpoints (/api/students, /api/classes, /api/attendance/report, /api/exams/results, /api/fees/payments, /api/fees/summary) and formats headers/rows for printing or CSV export.',
    verifiedSources: [
      'src/pages/ReportsPage.tsx',
      'src/utils/export.ts',
      'server/routes/students.ts',
      'server/routes/classes.ts',
      'server/routes/attendance.ts',
      'server/routes/exams.ts',
      'server/routes/fees.ts',
    ],
    highlights: [
      'Role-scoped report menu: Accountants see Student/Fee reports; Teachers see Academic/Attendance reports; Admins see all 6.',
      'Reuses existing backend APIs and role checks without duplicating aggregation endpoints.',
      'Generates CSV download and A4 print layout entirely on the client side via downloadCsv() and window.print().',
    ],
    legend: [
      { symbol: '──>>', label: 'Request / Call', meaning: 'Client fetch or export call' },
      { symbol: '-->>', label: 'Response', meaning: 'Structured table data' },
    ],
    mermaidCode: `sequenceDiagram
  autonumber
  actor U as Admin / Teacher / Accountant
  participant FE as ReportsPage
  participant API as Domain REST Endpoints
  participant MW as authenticateJWT + requireRoles
  participant DB as MongoDB Atlas
  participant EXP as export.ts (CSV / Print)

  U->>FE: Choose report type & filters (class, month, exam)
  FE->>API: GET endpoint matching selected reportType
  Note right of API: students -> /api/students<br/>classes -> /api/classes<br/>attendance -> /api/attendance/report<br/>exams -> /api/exams/results<br/>feeCollection -> /api/fees/payments<br/>outstandingFees -> /api/fees/summary
  API->>MW: Verify JWT & role permission
  alt Access denied (e.g. Teacher asks for Fees)
    MW-->>FE: 403 Forbidden
    FE-->>U: Display error alert
  else Authorized
    API->>DB: Execute Mongoose query & aggregations
    DB-->>API: Matching documents
    API-->>FE: 200 JSON dataset
    FE->>FE: Map JSON records to headers[] & rows[]
    FE-->>U: Render formatted report table
    opt User clicks Export Excel / CSV
      U->>FE: Click Export CSV
      FE->>EXP: downloadCsv(filename, headers, rows)
      EXP-->>U: Download UTF-8 CSV file
    end
    opt User clicks Print
      U->>FE: Click Print
      FE->>EXP: window.print() (A4 @media print)
      EXP-->>U: Browser print / Save PDF dialog
    end
  end`,
  },

  // ============================================================================
  // 4. ACTIVITY DIAGRAMS (6 separate workflows)
  // ============================================================================
  {
    id: 'act-login',
    section: 'activity',
    title: '1. User Login Process',
    subtitle: 'Role-tab check, DB readiness check, bcrypt authentication, and session setup',
    description:
      'Step-by-step control flow for portal authentication including the first-run Admin setup lock when zero accounts exist in MongoDB.',
    verifiedSources: ['src/pages/LoginPage.tsx', 'server/routes/auth.ts'],
    highlights: [
      'Automatic database health check on mount via GET /api/auth/status.',
      'First-run setup form appears only when userCount === 0.',
      'Three distinct failure gates: credentials, portal role mismatch, and deactivated account.',
    ],
    legend: [
      { symbol: '([Start/End])', label: 'Terminal Node', meaning: 'Workflow entry or completion' },
      { symbol: '{Decision}', label: 'Condition', meaning: 'Conditional branch or validation check' },
    ],
    mermaidCode: `flowchart TD
  Start([Start: Open Portal]) --> Status["GET /api/auth/status"]
  Status --> DbReady{"DB Configured<br/>& Connected?"}
  DbReady -- No --> DbErr["Show MongoDB Connection Error<br/>& Retry Button"]
  DbErr --> Status
  DbReady -- Yes --> NeedsSetup{"userCount === 0?"}
  NeedsSetup -- Yes --> SetupForm["Fill Initial Admin Setup Form"]
  SetupForm --> PostSetup["POST /api/auth/setup"]
  PostSetup --> SetupValid{"Valid Name,<br/>Email & Password?"}
  SetupValid -- No --> SetupForm
  SetupValid -- Yes --> SaveAdmin["Hash password (bcrypt 12)<br/>Create Admin & Sign JWT"]
  SaveAdmin --> EnterApp

  NeedsSetup -- No --> LoginForm["Select Role Tab + Enter<br/>Identifier & Password"]
  LoginForm --> PostLogin["POST /api/auth/login"]
  PostLogin --> Found{"User Found?"}
  Found -- No --> Err401["Return 401 Invalid Credentials"]
  Err401 --> LoginForm
  Found -- Yes --> RoleMatch{"Role Matches<br/>Selected Tab?"}
  RoleMatch -- No --> ErrRole["Return 403 Wrong Portal Tab"]
  ErrRole --> LoginForm
  RoleMatch -- Yes --> IsActive{"Account<br/>Active?"}
  IsActive -- No --> ErrInactive["Return 403 Deactivated"]
  ErrInactive --> LoginForm
  IsActive -- Yes --> PwdCheck{"bcrypt.compare<br/>Valid?"}
  PwdCheck -- No --> Err401
  PwdCheck -- Yes --> IssueJwt["Sign 12h JWT & Load SchoolSettings"]
  IssueJwt --> EnterApp(["End: Render Role-Scoped Dashboard"])`,
  },
  {
    id: 'act-student-admission',
    section: 'activity',
    title: '2. Student Admission Process',
    subtitle: 'Single admission modal vs Bulk Excel/CSV import pipeline',
    description:
      'Covers both single student registration through StudentsPage and the 6-step Excel/CSV bulk import pipeline (Template → Upload → Preview → Validate → Commit → Results).',
    verifiedSources: [
      'src/pages/StudentsPage.tsx',
      'server/routes/students.ts',
      'server/routes/studentImport.ts',
      'server/utils/studentImportValidator.ts',
    ],
    highlights: [
      'Auto-generates sequential numeric Student IDs (01, 02, ... 1000+) if omitted.',
      'Bulk import validates every row before committing valid records only.',
      'Rejects duplicate IDs cleanly with rejected-row CSV download.',
    ],
    legend: [
      { symbol: '([Start/End])', label: 'Terminal Node', meaning: 'Start or end of admission workflow' },
      { symbol: '{Decision}', label: 'Validation Gate', meaning: 'Branching validation or mode selection' },
    ],
    mermaidCode: `flowchart TD
  Start([Start: Admin Opens Students]) --> Mode{"Admission<br/>Mode?"}
  Mode -- Single Form --> FillForm["Enter Student Details<br/>(Optional ID / Photo)"]
  FillForm --> AutoId{"ID Blank?"}
  AutoId -- Yes --> GenId["Auto-Generate Next ID<br/>(01..1000+)"]
  AutoId -- No --> ValidateSingle
  GenId --> ValidateSingle{"Required Fields<br/>& Class Valid?"}
  ValidateSingle -- No --> ShowErr["Return 400 / 404 Error"]
  ShowErr --> FillForm
  ValidateSingle -- Yes --> SaveDoc["Insert Student Document"]
  SaveDoc --> DupCheck{"Duplicate ID<br/>(E11000)?"}
  DupCheck -- Yes --> Show409["Return 409 Conflict"]
  Show409 --> FillForm
  DupCheck -- No --> Done([End: Student Saved & Listed])

  Mode -- Bulk Excel Import --> Tpl["Download Excel Template"]
  Tpl --> Upload["Upload .xlsx / .xls / .csv<br/>(Max 10 MB, 5000 Rows)"]
  Upload --> Parse["Parse Rows (ExcelJS)"]
  Parse --> ValidateRows["Validate Fields, Class Names<br/>& Duplicate IDs"]
  ValidateRows --> FixCheck{"Any Invalid or<br/>Duplicate Rows?"}
  FixCheck -- Yes --> EditCells["Edit Highlighted Cells &<br/>Re-validate OR Skip Bad Rows"]
  EditCells --> ValidateRows
  FixCheck -- No --> Commit["POST /api/students/import/commit"]
  Commit --> SaveBatch["Insert Valid Students & Report<br/>Imported / Failed Summary"]
  SaveBatch --> Done`,
  },
  {
    id: 'act-attendance',
    section: 'activity',
    title: '3. Attendance Recording Process',
    subtitle: 'Roll-call marking, teacher submission lock, barcode scan, and live QR session',
    description:
      'Illustrates the three attendance capture methods and the lock/unlock governance enforced between Teachers and School Admins.',
    verifiedSources: [
      'src/pages/AttendancePage.tsx',
      'src/components/attendance/ScanAttendanceTab.tsx',
      'server/routes/attendance.ts',
      'server/routes/attendanceQrPublic.ts',
    ],
    highlights: [
      'Teacher submissions automatically set lockedForTeacher=true.',
      'Admin may unlock any date/class via PATCH /api/attendance/unlock.',
      'Live QR session prevents one device from marking multiple students.',
    ],
    legend: [
      { symbol: '([Start/End])', label: 'Terminal Node', meaning: 'Workflow start or end' },
      { symbol: '{Decision}', label: 'Gate', meaning: 'Role, lock, or duplicate check' },
    ],
    mermaidCode: `flowchart TD
  Start([Start: Open Attendance]) --> PickMethod{"Select Capture<br/>Method"}

  PickMethod -- Manual Sheet --> PickClassDate["Select Class & Date"]
  PickClassDate --> CheckLock{"Teacher & Sheet<br/>Already Locked?"}
  CheckLock -- Yes --> HideSheet["Show Locked Notice<br/>(Only Admin Can Unlock)"]
  HideSheet --> End([End])
  CheckLock -- No --> MarkStatuses["Mark Present / Absent /<br/>Late / Excused"]
  MarkStatuses --> Confirm{"Teacher Confirms<br/>Lock Warning?"}
  Confirm -- No --> MarkStatuses
  Confirm -- Yes --> UpsertSheet["Upsert Attendance Doc<br/>(lockedForTeacher=true if Teacher)"]
  UpsertSheet --> End

  PickMethod -- ID Card Scanner --> ScanCode["Scan Student ID via<br/>Camera or USB Scanner"]
  ScanCode --> PostScan["POST /api/attendance/scan"]
  PostScan --> ValidStu{"Student Found &<br/>Assigned Class?"}
  ValidStu -- No --> ScanErr["Play Error & Show Message"]
  ScanErr --> ScanCode
  ValidStu -- Yes --> RecordScan["Upsert Student Status &<br/>Update Session Summary"]
  RecordScan --> End

  PickMethod -- Live Classroom QR --> CreateQr["POST /api/attendance/qr-session<br/>Display QR & Short Code"]
  CreateQr --> StudentScans["Student Scans QR on Phone"]
  StudentScans --> CheckDev{"Device Cookie or<br/>Student Already Used?"}
  CheckDev -- Yes --> DenyQr["Reject 409 Duplicate Check-In"]
  DenyQr --> End
  CheckDev -- No --> AcceptQr["Record Check-In + Set Signed Cookie<br/>+ Upsert Attendance Record"]
  AcceptQr --> CloseQr["Teacher Closes or Expires Session"]
  CloseQr --> End`,
  },
  {
    id: 'act-exams',
    section: 'activity',
    title: '4. Examination Process',
    subtitle: 'Setup, timetable scheduling, conflict detection, mark entry, and report card printing',
    description:
      'Complete academic assessment cycle from creating the examination period through Excel or manual timetable scheduling, score entry, grading calculation, and printable report cards.',
    verifiedSources: [
      'src/pages/ExamsPage.tsx',
      'server/routes/examinations.ts',
      'server/routes/exams.ts',
      'server/routes/examImport.ts',
      'server/routes/examScheduleImport.ts',
    ],
    highlights: [
      'Automatic detection of room, class, and invigilator time overlaps.',
      'Supports bulk Excel import for both examination schedules and student marks.',
      'Dynamic grading scale fetched from SchoolSettings (grade, minPercent, EN/SO remark).',
    ],
    legend: [
      { symbol: '([Start/End])', label: 'Terminal Node', meaning: 'Lifecycle start or completion' },
      { symbol: '{Decision}', label: 'Check', meaning: 'Conflict or validation decision' },
    ],
    mermaidCode: `flowchart TD
  Start([Start: Admin Creates Exam]) --> CreateExam["POST /api/examinations<br/>(Name, Year, Term, Dates)"]
  CreateExam --> AddSchedules["Add ExamSchedule Rows<br/>(Manual or Excel Import)"]
  AddSchedules --> ConflictCheck{"Date, Room or<br/>Invigilator Conflict?"}
  ConflictCheck -- Yes --> FixConflict["Adjust Slot Time,<br/>Room or Invigilator"]
  FixConflict --> ConflictCheck
  ConflictCheck -- No --> SaveTimetable["Save Complete Timetable"]
  SaveTimetable --> MarkEntry{"Enter Student Marks<br/>Mode?"}
  MarkEntry -- Manual Grid --> PutMarks["PUT /api/exams/marks"]
  MarkEntry -- Excel Import --> ImportMarks["Upload → Validate → Commit<br/>/api/exams/import/*"]
  PutMarks --> ValidateScore
  ImportMarks --> ValidateScore{"Scores Within<br/>0..maxMarks?"}
  ValidateScore -- No --> ScoreErr["Show Row Error & Fix"]
  ScoreErr --> MarkEntry
  ValidateScore -- Yes --> PersistMarks["Upsert ExamResult.marks[]"]
  PersistMarks --> CalcGrade["Compute Totals, Percentage,<br/>Rank & GradingScale Remark"]
  CalcGrade --> ReportCard["Render Printable Report Card<br/>& Publish to Student/Parent Portals"]
  ReportCard --> End([End: Examination Completed])`,
  },
  {
    id: 'act-fee-collection',
    section: 'activity',
    title: '5. Fee Collection Process',
    subtitle: 'Balance lookup, payment recording, receipt generation, and automated SMS reminders',
    description:
      'Connects manual tuition collection with the automated background SMS fee reminder scheduler running every 15 minutes inside the server.',
    verifiedSources: [
      'src/pages/FeesPage.tsx',
      'server/routes/fees.ts',
      'server/services/feeReminderScheduler.ts',
      'server/services/feeReminderService.ts',
      'server/services/smsProvider.ts',
    ],
    highlights: [
      'Uses Student.customFeeOverride when set; otherwise falls back to Classroom.tuitionFee.',
      'Automated SMS reminders evaluate due & overdue balances with repeat cooldown protection.',
      'Falls back safely to Outbox Simulator when no external SMS gateway env vars are configured.',
    ],
    legend: [
      { symbol: '([Start/End])', label: 'Terminal Node', meaning: 'Start or finish of finance flow' },
      { symbol: '{Decision}', label: 'Branch', meaning: 'Balance or gateway check' },
    ],
    mermaidCode: `flowchart TD
  Start([Start: Fees & Finance]) --> Action{"Select Finance<br/>Action"}

  Action -- Collect Payment --> LoadSummary["GET /api/fees/summary<br/>(Calculate Tuition − Paid)"]
  LoadSummary --> SelectStudent["Select Student & Enter<br/>Amount, Date & Method"]
  SelectStudent --> ValidPay{"Amount > 0 &<br/>Valid YYYY-MM-DD?"}
  ValidPay -- No --> PayErr["Show 400 Validation Error"]
  PayErr --> SelectStudent
  ValidPay -- Yes --> GenReceipt["Generate RCP-YYYY-NNNN-RRRR<br/>Create FeePayment Doc"]
  GenReceipt --> PrintRcpt["Display Printable Receipt<br/>(Cash / EVC Plus / Zaad / Sahal / Bank)"]
  PrintRcpt --> End([End])

  Action -- Automated SMS Reminder --> SchedulerTick["15-min Scheduler Tick<br/>(runScheduledCheckIfDue)"]
  SchedulerTick --> DueRun{"Enabled & Past<br/>runAtHour UTC?"}
  DueRun -- No --> End
  DueRun -- Yes --> ComputeQueue["Find Students With Balance > 0<br/>(Due Soon or Overdue)"]
  ComputeQueue --> CooldownCheck{"Outside Repeat<br/>Cooldown Days?"}
  CooldownCheck -- No --> SkipLog["Skip Already Reminded"]
  CooldownCheck -- Yes --> GatewayCheck{"External SMS<br/>Provider Set?"}
  GatewayCheck -- Yes --> SendExt["Send via Twilio / Africa's Talking<br/>or Public Webhook"]
  GatewayCheck -- No --> SendSim["Record in Outbox Simulator"]
  SendExt --> LogSms["Write SmsNotificationLog"]
  SendSim --> LogSms
  SkipLog --> End
  LogSms --> End`,
  },
  {
    id: 'act-report-generation',
    section: 'activity',
    title: '6. Report Generation Process',
    subtitle: 'Role filtering, API querying, tabular rendering, CSV export, and A4 print',
    description:
      'Illustrates how ReportsPage dynamically builds the 6 supported institutional reports while strictly honoring the active user role.',
    verifiedSources: ['src/pages/ReportsPage.tsx', 'src/utils/export.ts'],
    highlights: [
      'Filters available report types by role before rendering the selector.',
      'Reuses canonical REST API endpoints with query parameters.',
      'Supports both UTF-8 CSV download and formatted A4 print layout.',
    ],
    legend: [
      { symbol: '([Start/End])', label: 'Terminal Node', meaning: 'Start or end of reporting flow' },
      { symbol: '{Decision}', label: 'Gate', meaning: 'Role or output format decision' },
    ],
    mermaidCode: `flowchart TD
  Start([Start: Open Reports Page]) --> FilterMenu["Determine Allowed Report Types<br/>Based on User.role"]
  FilterMenu --> PickReport["Select Report & Filters<br/>(Class / Month / Exam)"]
  PickReport --> FetchData["Call Corresponding Backend API<br/>with Bearer JWT"]
  FetchData --> RespOk{"HTTP 200?"}
  RespOk -- No --> ShowErr["Display API Error Message"]
  ShowErr --> PickReport
  RespOk -- Yes --> MapRows["Transform JSON to headers[]<br/>and tabular rows[]"]
  MapRows --> HasRows{"rows.length > 0?"}
  HasRows -- No --> EmptyView["Display No Records Found"]
  HasRows -- Yes --> RenderTable["Render Formatted Report Table"]
  RenderTable --> OutputChoice{"Export<br/>Action?"}
  OutputChoice -- Export CSV --> DownloadCsv["downloadCsv() → UTF-8 .csv"]
  OutputChoice -- Print / PDF --> PrintView["window.print() → A4 Layout"]
  DownloadCsv --> End([End])
  PrintView --> End
  EmptyView --> End`,
  },

  // ============================================================================
  // 5. COMPONENT DIAGRAM
  // ============================================================================
  {
    id: 'comp-architecture',
    section: 'component',
    title: 'Software Component Diagram',
    subtitle: 'Layered separation: React SPA, Express API, middleware, services, Mongoose models, and external SMS',
    description:
      'Verified dependency architecture of the running Dugsiga SMS full-stack codebase. Clearly separates the React/Vite presentation layer, Express routing and RBAC middleware, utility validators, background SMS services, 18 Mongoose models, and optional external SMS gateways.',
    verifiedSources: [
      'server.ts',
      'server/routes/*.ts',
      'server/services/*.ts',
      'server/utils/*.ts',
      'server/models/*.ts',
      'src/App.tsx',
      'src/utils/api.ts',
    ],
    highlights: [
      'Strict client-to-server REST communication via JSON + Bearer JWT (api.ts).',
      'Middleware pipeline enforces DB readiness (requireDb), JWT validity (authenticateJWT), and RBAC (requireRoles).',
      'Dedicated ExcelJS + Multer import pipelines handle bulk validation for 6 entities.',
      'External SMS integration is isolated inside smsProvider.ts with SSRF protection on webhooks.',
    ],
    legend: [
      { symbol: '──>', label: 'Dependency / Call', meaning: 'Component calls or imports target component' },
      { symbol: '-.->', label: 'Optional Integration', meaning: 'Invoked only when server environment secrets are configured' },
    ],
    mermaidCode: `flowchart TB
  subgraph Client["Frontend Layer (React 19 + Vite 8 + Tailwind v4)"]
    direction LR
    AppShell["AppShell & Role Navigation<br/>(src/components/layout/AppShell.tsx)"]
    Pages["18 Domain Pages & Portals<br/>(Dashboard, Students, Exams, Fees...)"]
    Contexts["AuthContext & ThemeContext<br/>(EN/SO i18n + Light/Dark)"]
    ApiClient["HTTP Client (src/utils/api.ts)<br/>In-Memory JWT + XHR Upload"]
    ArchDocs["UML & Architecture Docs<br/>(Admin Only + Mermaid)"]
    QrClient["QR Camera / Generator<br/>(html5-qrcode + qrcode)"]
  end

  subgraph Server["Backend Layer (Node.js + Express 4 — server.ts)"]
    direction TB
    Middleware["Security & DB Middleware<br/>CORS, express.json(5mb), requireDb,<br/>authenticateJWT, requireRoles"]

    subgraph Routes["27 REST Route Modules (server/routes/)"]
      R_Auth["Auth, Users, Settings,<br/>AcademicYears, Backup"]
      R_Acad["Students, Teachers, Classes,<br/>Timetable, Homework + Imports"]
      R_Att["Attendance & Public<br/>QR Check-In (/api/checkin)"]
      R_Exam["Examinations, ExamResults<br/>+ Excel Import Routes"]
      R_Fin["Fees, Expenses, SMS Reminders,<br/>Dashboard, Announcements, Portals"]
    end

    subgraph Services["Services & Utilities"]
      S_Sched["feeReminderScheduler.ts<br/>(15-min interval)"]
      S_Rem["feeReminderService.ts<br/>(Balance & Cooldown Engine)"]
      S_Sms["smsProvider.ts<br/>(SSRF-safe Dispatch)"]
      U_Excel["ExcelJS Validators &<br/>Spreadsheets (6 pipelines)"]
      U_Sec["sanitize.ts & studentIdHelper.ts"]
    end

    Models["18 Mongoose Models<br/>(server/models/*.ts)"]
    DbConn["MongoDB Manager<br/>(server/db.ts)"]
  end

  subgraph Data["Database Layer"]
    Mongo[("MongoDB Atlas<br/>NoSQL Document Store<br/>18 Collections")]
  end

  subgraph External["External Gateways (Optional Env Vars)"]
    Twilio["Twilio REST API<br/>(api.twilio.com)"]
    AT["Africa's Talking API<br/>(api.africastalking.com)"]
    Webhook["Custom SMS Webhook<br/>(SMS_WEBHOOK_URL)"]
  end

  AppShell --> Pages
  AppShell --> ArchDocs
  Pages --> Contexts
  Pages --> QrClient
  Pages --> ApiClient
  Contexts --> ApiClient

  ApiClient -->|HTTPS JSON + Bearer JWT| Middleware
  Middleware --> R_Auth
  Middleware --> R_Acad
  Middleware --> R_Att
  Middleware --> R_Exam
  Middleware --> R_Fin

  R_Acad --> U_Excel
  R_Acad --> U_Sec
  R_Exam --> U_Excel
  R_Fin --> S_Rem
  S_Sched --> S_Rem
  S_Rem --> S_Sms

  R_Auth --> Models
  R_Acad --> Models
  R_Att --> Models
  R_Exam --> Models
  R_Fin --> Models
  S_Rem --> Models

  Models --> DbConn
  DbConn -->|Mongoose 9 / TLS| Mongo

  S_Sms -.->|HTTPS Basic Auth| Twilio
  S_Sms -.->|HTTPS apiKey| AT
  S_Sms -.->|HTTPS Bearer| Webhook`,
  },

  // ============================================================================
  // 6. DEPLOYMENT DIAGRAM
  // ============================================================================
  {
    id: 'deploy-infrastructure',
    section: 'deployment',
    title: 'Deployment Diagram',
    subtitle: 'Verified hosting topologies: Split (Cloudflare Pages + Render) and Unified Express SPA',
    description:
      'Reflects the verified deployment instructions in README.md and runtime switches in server/config.ts (`SERVE_FRONTEND`, `CORS_ORIGIN`, `PORT`, `MONGODB_URI`, `VITE_API_URL`). No email service, S3 bucket, or Redis cache exists in the codebase.',
    verifiedSources: [
      'README.md',
      'package.json',
      'vite.config.ts',
      'server.ts',
      'server/config.ts',
      '.env.example',
    ],
    highlights: [
      'Production builds bundle React SPA to dist/ and compile Express server to server.js via esbuild.',
      'Unified mode serves dist/ directly from Express when SERVE_FRONTEND !== "false".',
      'Split mode hosts dist/ on Cloudflare Pages with VITE_API_URL pointing to Render Web Service.',
      'Uploaded files and photos are NOT sent to object storage; Excel buffers live in RAM and photos store as data:image/ or https:// strings.',
    ],
    legend: [
      { symbol: '──>', label: 'Active Protocol', meaning: 'Verified HTTPS/TLS runtime traffic' },
      { symbol: '-.->', label: 'Optional Path', meaning: 'Enabled only when corresponding env variable is set' },
    ],
    mermaidCode: `flowchart LR
  subgraph ClientNode["«device» Client Browser"]
    Browser["Desktop / Mobile Browser<br/>React 19 SPA (In-Memory JWT)<br/>Signed Check-In Cookie"]
  end

  subgraph FrontendNode["«hosting» Frontend Static Host (Optional Split)"]
    CF["Cloudflare Pages<br/>Build: npx vite build → dist/<br/>Env: VITE_API_URL"]
  end

  subgraph BackendNode["«container» Backend Server (Render Web Service)"]
    Node["Node.js 22 Runtime<br/>Start: NODE_ENV=production node server.js<br/>Express 4 (trust proxy: 1, Port: PORT/3000)"]
    EnvCfg["Environment Config (.env / Secrets)<br/>MONGODB_URI, JWT_SECRET, CORS_ORIGIN,<br/>SERVE_FRONTEND, SMS_*"]
    InProc["In-Process Workers & Memory<br/>• feeReminderScheduler (15m)<br/>• Multer RAM Buffers (ExcelJS)<br/>• Static dist/ (if SERVE_FRONTEND!=false)"]
    Node --- EnvCfg
    Node --- InProc
  end

  subgraph DbNode["«cloud db» MongoDB Atlas"]
    Atlas[("MongoDB Cluster (M0+)<br/>URI: mongodb+srv://...<br/>TLS Encrypted<br/>18 Collections")]
  end

  subgraph ExtNode["«external services» Optional SMS Gateways"]
    SmsExt["Twilio / Africa's Talking / Webhook<br/>(Falls back to Outbox Simulator if unset)"]
  end

  Browser -->|HTTPS GET Static Assets| CF
  CF -.->|Points Browser API Calls via VITE_API_URL| Node
  Browser -->|HTTPS REST /api/* + CORS + Bearer JWT| Node
  Node -->|TLS Wire Protocol / Mongoose 9| Atlas
  InProc -.->|"HTTPS POST (AbortSignal 15s)"| SmsExt`,
  },
];

export const ER_OVERVIEW_DIAGRAM: UmlDiagramDefinition = {
  id: 'mongo-er-overview',
  section: 'classDiagram',
  title: 'MongoDB Collection Relationship Map',
  subtitle: 'High-level visual map across all 18 verified Mongoose collections',
  description:
    'Visual overview of how all 18 collections in MongoDB Atlas connect via ObjectId references and embedded subdocument arrays. Dashed/labeled relationships indicate MongoDB ObjectId references populated at query time.',
  verifiedSources: ['server/models/*.ts'],
  highlights: [
    '18 total Mongoose models mapped directly to MongoDB collections.',
    '6 collections contain embedded subdocument arrays (Student, AcademicYear, Attendance, AttendanceQrSession, ExamResult, SchoolSettings).',
    'Classroom serves as the central hub connecting Students, Teachers, Timetable, Homework, Attendance, Exams, and Fees.',
  ],
  legend: [
    { symbol: '||--o{', label: '1 to Many', meaning: 'One parent document referenced by many child documents' },
    { symbol: '}o--o{', label: 'Many to Many', meaning: 'Bidirectional/array ObjectId references' },
  ],
  mermaidCode: `erDiagram
  USER ||--o| TEACHER : "teacherRef"
  USER ||--o| STUDENT : "studentRef"
  USER }o--o{ STUDENT : "childrenRefs"
  TEACHER }o--o{ CLASSROOM : "assignedClasses"
  TEACHER ||--o{ CLASSROOM : "classTeacherId"
  CLASSROOM ||--o{ STUDENT : "classId"
  CLASSROOM ||--o{ TIMETABLE : "classId"
  TEACHER ||--o{ TIMETABLE : "teacherId"
  CLASSROOM ||--o{ HOMEWORK : "classId"
  USER ||--o{ HOMEWORK : "assignedBy"
  CLASSROOM ||--o{ ATTENDANCE : "classId"
  USER ||--o{ ATTENDANCE : "recordedBy"
  CLASSROOM ||--o{ ATTENDANCE_QR_SESSION : "classId"
  USER ||--o{ ATTENDANCE_QR_SESSION : "createdBy"
  EXAMINATION ||--o{ EXAM_SCHEDULE : "examinationId"
  CLASSROOM ||--o{ EXAM_SCHEDULE : "classId"
  TEACHER ||--o{ EXAM_SCHEDULE : "invigilatorId"
  EXAMINATION ||--o{ EXAM_RESULT : "examinationId"
  CLASSROOM ||--o{ EXAM_RESULT : "classId"
  USER ||--o{ EXAM_RESULT : "recordedBy"
  STUDENT ||--o{ FEE_PAYMENT : "studentId"
  CLASSROOM ||--o{ FEE_PAYMENT : "classId"
  USER ||--o{ FEE_PAYMENT : "recordedBy"
  USER ||--o{ EXPENSE : "recordedBy"
  CLASSROOM ||--o{ ANNOUNCEMENT : "targetClassId"
  USER ||--o{ ANNOUNCEMENT : "createdBy"
  STUDENT ||--o{ SMS_NOTIFICATION_LOG : "studentId"
  USER ||--o{ SMS_NOTIFICATION_LOG : "triggeredBy"
  ACADEMIC_YEAR {
    string name PK
    bool isCurrent
    array terms_embedded
  }
  SCHOOL_SETTINGS {
    string schoolName
    string currencyCode
    array gradingScale_embedded
  }
  SMS_AUTOMATION_SETTINGS {
    bool enabled
    string feeDueDate
    number repeatEveryDays
  }`,
};
