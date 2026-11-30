import sequelize from "../src/config/database.js";
import Skill from "../src/models/skill.model.js";
import Project from "../src/models/project.model.js";
import "../src/models/associations.model.js";

const projects = [
  {
    title: "Personal Expense Tracker API",
    description: "Build an API that helps individuals record, categorize, and monitor personal expenses and spending patterns.",
    careerField: "Technology & Software Development",
    category: "Backend Development",
    projectType: "solo",
    difficulty: "beginner",
    estimatedHours: 12,
    instructions: "Design expense resources and CRUD endpoints. Store expenses in PostgreSQL. Implement validation, category filtering, pagination, and consistent error responses.",
    deliverables: ["GitHub repository", "API documentation", "Database schema", "Postman collection", "README with setup instructions"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Student Record Management API",
    description: "Create a backend system for managing student profiles, academic records, courses, and enrollment information.",
    careerField: "Technology & Software Development",
    category: "Education Technology",
    projectType: "solo",
    difficulty: "beginner",
    estimatedHours: 15,
    instructions: "Create student and course resources. Implement CRUD operations, input validation, relational database tables, search, and pagination.",
    deliverables: ["GitHub repository", "Entity relationship diagram", "API documentation", "Postman collection"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Task Management API",
    description: "Build an API for creating tasks, assigning priorities, tracking completion, and organizing personal work.",
    careerField: "Technology & Software Development",
    category: "Productivity Software",
    projectType: "solo",
    difficulty: "beginner",
    estimatedHours: 15,
    instructions: "Create task resources with title, description, status, priority, and due date. Add filtering, sorting, pagination, and validation.",
    deliverables: ["GitHub repository", "API documentation", "Database schema", "Test collection"],
    skills: ["JavaScript", "Node.js", "Express.js", "REST API Design"],
  },
  {
    title: "URL Shortener Service",
    description: "Develop a service that converts long URLs into short links and tracks link usage.",
    careerField: "Technology & Software Development",
    category: "Backend Development",
    projectType: "solo",
    difficulty: "beginner",
    estimatedHours: 18,
    instructions: "Generate unique short codes, save original URLs, implement redirect endpoints, validate URLs, and track click counts.",
    deliverables: ["GitHub repository", "API documentation", "Database schema", "URL testing examples"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Blog Publishing API",
    description: "Create a blogging backend with user accounts, articles, comments, categories, and publishing workflows.",
    careerField: "Technology & Software Development",
    category: "Content Management",
    projectType: "solo",
    difficulty: "intermediate",
    estimatedHours: 24,
    instructions: "Implement authentication, protected article creation, editing, publishing, comments, category filtering, and ownership checks.",
    deliverables: ["GitHub repository", "Authentication flow documentation", "API specification", "Database schema", "Automated tests"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Inventory Management API",
    description: "Build an inventory backend for tracking products, stock quantities, suppliers, and stock movements.",
    careerField: "Technology & Software Development",
    category: "Business Software",
    projectType: "solo",
    difficulty: "intermediate",
    estimatedHours: 30,
    instructions: "Create product and supplier resources. Record stock additions and removals, prevent invalid stock updates, and implement low-stock filtering and transaction-safe operations.",
    deliverables: ["GitHub repository", "Database schema", "API documentation", "Stock movement examples", "Test collection"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Job Application Tracker",
    description: "Create an API that helps job seekers organize applications, employers, interview stages, and application notes.",
    careerField: "Technology & Software Development",
    category: "Career Technology",
    projectType: "solo",
    difficulty: "intermediate",
    estimatedHours: 30,
    instructions: "Build application and employer resources. Track application statuses, interview dates, notes, and status history. Add filtering and summary endpoints.",
    deliverables: ["GitHub repository", "API documentation", "Database schema", "Example application workflow", "Postman collection"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "E-commerce Backend API",
    description: "Develop an e-commerce backend supporting products, customers, carts, orders, and payment status tracking.",
    careerField: "Technology & Software Development",
    category: "E-commerce",
    projectType: "solo",
    difficulty: "advanced",
    estimatedHours: 45,
    instructions: "Design product, cart, order, and customer resources. Implement authentication, inventory checks, transactional order creation, order history, and role-based access. Use simulated payment states rather than processing real payments.",
    deliverables: ["GitHub repository", "ER diagram", "OpenAPI documentation", "Order workflow", "Automated tests"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Learning Management API",
    description: "Build a learning platform backend for courses, modules, lessons, enrollments, and learner progress.",
    careerField: "Technology & Software Development",
    category: "Education Technology",
    projectType: "solo",
    difficulty: "advanced",
    estimatedHours: 50,
    instructions: "Implement course publishing, lesson management, student enrollment, progress tracking, and completion rules. Protect instructor and learner operations.",
    deliverables: ["GitHub repository", "Database relationship diagram", "API documentation", "Enrollment workflow", "Test suite"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Event Booking and Ticketing API",
    description: "Create an event booking backend with event listings, seat availability, reservations, and ticket records.",
    careerField: "Technology & Software Development",
    category: "Booking Systems",
    projectType: "solo",
    difficulty: "advanced",
    estimatedHours: 45,
    instructions: "Build event and reservation resources. Prevent overbooking through database transactions and appropriate concurrency controls. Add cancellation and booking status workflows.",
    deliverables: ["GitHub repository", "Database schema", "API documentation", "Booking workflow tests", "Concurrency test scenarios"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "School Management Platform API",
    description: "Work as a team to build a school management backend covering students, teachers, classes, attendance, and academic records.",
    careerField: "Technology & Software Development",
    category: "Education Technology",
    projectType: "team",
    difficulty: "intermediate",
    estimatedHours: 40,
    instructions: "Divide the backend into modules for users, students, teachers, classes, and attendance. Agree on shared API conventions, database relationships, and integration contracts.",
    deliverables: ["Shared GitHub repository", "Team contribution records", "ER diagram", "OpenAPI specification", "Integration tests"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Collaborative Project Management API",
    description: "Build a team project platform with workspaces, members, projects, tasks, assignments, and progress tracking.",
    careerField: "Technology & Software Development",
    category: "Productivity Software",
    projectType: "team",
    difficulty: "intermediate",
    estimatedHours: 40,
    instructions: "Create workspace and project modules. Implement membership roles, task assignments, status changes, comments, and activity history. Coordinate API contracts between team members.",
    deliverables: ["GitHub repository", "API documentation", "Database schema", "Team workflow demonstration", "Integration tests"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Community Discussion Platform",
    description: "Develop a community backend where users can publish discussions, comment, react, and manage topics.",
    careerField: "Technology & Software Development",
    category: "Social Platforms",
    projectType: "team",
    difficulty: "intermediate",
    estimatedHours: 35,
    instructions: "Build user, topic, post, comment, and reaction modules. Add authorization, pagination, moderation actions, and consistent response formats.",
    deliverables: ["Shared GitHub repository", "API specification", "Database schema", "Moderation workflow", "Team testing report"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Digital Wallet Simulation API",
    description: "Create a simulated wallet backend that supports account balances, transfers, transaction histories, and ledger records.",
    careerField: "Technology & Software Development",
    category: "Financial Technology",
    projectType: "team",
    difficulty: "advanced",
    estimatedHours: 55,
    instructions: "Design an immutable transaction ledger. Implement simulated deposits, withdrawals, and transfers with database transactions, idempotency keys, balance validation, and audit trails. Do not connect to real financial accounts.",
    deliverables: ["GitHub repository", "Ledger data model", "API documentation", "Idempotency tests", "Transaction integrity report"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Food Ordering and Delivery API",
    description: "Build a platform backend connecting customers, restaurants, menu items, orders, and delivery assignments.",
    careerField: "Technology & Software Development",
    category: "Marketplace Platforms",
    projectType: "team",
    difficulty: "advanced",
    estimatedHours: 50,
    instructions: "Separate restaurant, menu, customer, order, and delivery modules. Implement order state transitions, availability checks, assignment workflows, and transactional order creation.",
    deliverables: ["Shared GitHub repository", "API documentation", "Database schema", "Order lifecycle demonstration", "Integration tests"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Recruitment and Job Matching Platform",
    description: "Develop a recruitment backend where employers publish vacancies and candidates manage profiles and applications.",
    careerField: "Technology & Software Development",
    category: "Career Technology",
    projectType: "team",
    difficulty: "advanced",
    estimatedHours: 55,
    instructions: "Build employer, candidate, vacancy, and application modules. Implement skill-based filtering, matching explanations, application tracking, and role-based permissions.",
    deliverables: ["GitHub repository", "Matching logic documentation", "Database schema", "OpenAPI specification", "Matching test cases"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Healthcare Appointment Booking API",
    description: "Build a scheduling backend for patients, healthcare providers, appointment slots, and booking records.",
    careerField: "Technology & Software Development",
    category: "Health Technology",
    projectType: "team",
    difficulty: "intermediate",
    estimatedHours: 40,
    instructions: "Implement provider availability, appointment booking, cancellation, and scheduling conflict prevention. Use fictional test data only and apply strict access controls.",
    deliverables: ["GitHub repository", "Database schema", "API documentation", "Scheduling conflict tests", "Security considerations"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Real Estate Listing Platform API",
    description: "Create a backend for property listings, agents, property searches, saved listings, and viewing requests.",
    careerField: "Technology & Software Development",
    category: "Marketplace Platforms",
    projectType: "team",
    difficulty: "intermediate",
    estimatedHours: 35,
    instructions: "Create property and agent resources. Add search by location, property type, and price range. Implement listing ownership, saved properties, and viewing request workflows.",
    deliverables: ["Shared GitHub repository", "API documentation", "Database schema", "Search endpoint examples", "Integration tests"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Online Examination Platform API",
    description: "Develop an examination backend supporting question banks, exam schedules, student submissions, and automated scoring.",
    careerField: "Technology & Software Development",
    category: "Education Technology",
    projectType: "team",
    difficulty: "advanced",
    estimatedHours: 50,
    instructions: "Build question, exam, enrollment, submission, and result modules. Implement exam timing, submission rules, objective scoring, and controlled access to questions and results.",
    deliverables: ["GitHub repository", "Database schema", "API documentation", "Scoring test cases", "Exam workflow demonstration"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
  {
    title: "Fintech Transaction Processing System",
    description: "Work as a team to design a transaction event-processing backend with reliable processing, retries, and dead-letter handling.",
    careerField: "Technology & Software Development",
    category: "Financial Technology",
    projectType: "team",
    difficulty: "advanced",
    estimatedHours: 60,
    instructions: "Design transaction event schemas and processing states. Implement idempotent event handling, retry policies, audit logs, failure recovery, and dead-letter processing. Use simulated transactions and test data.",
    deliverables: ["Shared GitHub repository", "System architecture diagram", "Event lifecycle documentation", "Failure recovery tests", "API specification"],
    skills: ["JavaScript", "Node.js", "Express.js", "PostgreSQL", "REST API Design"],
  },
];

async function seedProjectCatalogue() {
  try {
    await sequelize.authenticate();
    console.log("Connected to SkillBridge PostgreSQL.");

    const transaction = await sequelize.transaction();

    try {
      const skillRecords = await Skill.findAll({
        where: { isActive: true },
        attributes: ["id", "name"],
        transaction,
      });

      const skillMap = new Map(
        skillRecords.map((skill) => [skill.name, skill.id]),
      );

      const requiredSkills = [
        "JavaScript",
        "Node.js",
        "Express.js",
        "PostgreSQL",
        "REST API Design",
      ];

      const missingSkills = requiredSkills.filter(
        (name) => !skillMap.has(name),
      );

      if (missingSkills.length > 0) {
        throw new Error(
          `Missing active skills: ${missingSkills.join(", ")}`,
        );
      }

      let created = 0;
      let updated = 0;

      for (const item of projects) {
        const { skills, ...projectData } = item;

        const skillIds = skills.map((name) => {
          const id = skillMap.get(name);

          if (!id) {
            throw new Error(`Unknown skill: ${name}`);
          }

          return id;
        });

        let project = await Project.findOne({
          where: { title: item.title },
          transaction,
        });

        if (project) {
          await project.update(
            { ...projectData, isActive: true },
            { transaction },
          );
          updated++;
        } else {
          project = await Project.create(
            { ...projectData, isActive: true },
            { transaction },
          );
          created++;
        }

        await project.setSkills(skillIds, { transaction });
      }

      await transaction.commit();

      console.log("----------------------------------");
      console.log("Project catalogue seeded successfully.");
      console.log(`Total catalogue projects: ${projects.length}`);
      console.log(`Created: ${created}`);
      console.log(`Updated: ${updated}`);
      console.log("----------------------------------");
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  } catch (error) {
    console.error("Project catalogue seeding failed:", error);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

seedProjectCatalogue();


