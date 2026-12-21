try {
  process.loadEnvFile(".env.local");
} catch {}
import { getDb } from "./index";
import { questions } from "./schema";

const SEED_DATA = [
  // 100 Level
  { level: "100", course: "Engineering Mathematics", code: "MTH 101", year: "2023", topic: "Differentiation", type: "Calculation", question: "Differentiate y = 3x³ − 5x² + 7x − 2 with respect to x. Find dy/dx when x = 2.", answer: "dy/dx = 9x² − 10x + 7. At x = 2: dy/dx = 9(4) − 10(2) + 7 = 36 − 20 + 7 = 23" },
  { level: "100", course: "Engineering Mathematics", code: "MTH 101", year: "2023", topic: "Integration", type: "Calculation", question: "Evaluate ∫(4x³ + 6x − 3) dx.", answer: "∫(4x³ + 6x − 3) dx = x⁴ + 3x² − 3x + C" },
  { level: "100", course: "Engineering Mathematics", code: "MTH 101", year: "2022", topic: "Matrices", type: "Calculation", question: "Find the determinant of A = [[2, 3], [1, 4]].", answer: "det(A) = (2)(4) − (3)(1) = 8 − 3 = 5" },
  { level: "100", course: "Applied Mechanics", code: "MEE 101", year: "2023", topic: "Laws of Motion", type: "Theory", question: "State Newton's three laws of motion and give one engineering application of each.", answer: "1st Law (Inertia): seatbelts. 2nd Law (F=ma): braking distance. 3rd Law (Action-Reaction): rocket propulsion." },
  { level: "100", course: "Introduction to Computing", code: "CSC 101", year: "2023", topic: "Number Systems", type: "Calculation", question: "Convert decimal 245 to binary.", answer: "11110101₂" },
  { level: "100", course: "General Studies", code: "GST 101", year: "2024", topic: "Logical Reasoning", type: "MCQ", question: "If all A are B, and some B are C, which conclusion is definitely valid?", answer: JSON.stringify({ correct: "B", options: { A: "All A are C", B: "Some B are A", C: "No C is A", D: "All C are B" } }) },
  { level: "100", course: "Engineering Mathematics", code: "MTH 101", year: "2024", topic: "Algebra", type: "MCQ", question: "What is the value of log₁₀(1000)?", answer: JSON.stringify({ correct: "C", options: { A: "1", B: "2", C: "3", D: "4" } }) },
  { level: "100", course: "Engineering Physics", code: "PHY 101", year: "2024", topic: "Kinematics", type: "MCQ", question: "A body starting from rest accelerates uniformly at 4 m/s² for 5 seconds. What is the distance covered?", answer: JSON.stringify({ correct: "C", options: { A: "20 m", B: "40 m", C: "50 m", D: "100 m" } }) },
  { level: "100", course: "Introduction to Computing", code: "CSC 101", year: "2024", topic: "Architecture", type: "MCQ", question: "Which part of the computer CPU is responsible for carrying out arithmetic and logic operations?", answer: JSON.stringify({ correct: "A", options: { A: "ALU (Arithmetic Logic Unit)", B: "Control Unit", C: "Cache Memory", D: "Register Bus" } }) },
  { level: "100", course: "Engineering Chemistry", code: "CHM 101", year: "2024", topic: "Chemical Bonding", type: "MCQ", question: "What type of bond is formed by the complete transfer of one or more electrons between atoms?", answer: JSON.stringify({ correct: "B", options: { A: "Covalent Bond", B: "Ionic / Electrovalent Bond", C: "Hydrogen Bond", D: "Metallic Bond" } }) },

  // 200 Level
  { level: "200", course: "Engineering Mathematics II", code: "MTH 201", year: "2024", topic: "ODE", type: "Calculation", question: "Solve y'' + 3y' − 10y = 0, y(0)=2, y'(0)=1.", answer: "y = (11/7)e^(2t) + (3/7)e^(−5t)" },
  { level: "200", course: "Fluid Mechanics", code: "MEE 201", year: "2024", topic: "Bernoulli", type: "Calculation", question: "Water flows through a pipe narrowing from 0.4m to 0.2m diameter. v₁=2m/s, P₁=200kPa. Find P₂. (ρ=1000 kg/m³)", answer: "v₂=8m/s, P₂=170 kPa" },
  { level: "200", course: "Strength of Materials", code: "CVE 201", year: "2024", topic: "Stress & Strain", type: "MCQ", question: "Hooke's Law is valid up to which limit on the stress-strain curve?", answer: JSON.stringify({ correct: "A", options: { A: "Proportional Limit", B: "Elastic Limit", C: "Yield Point", D: "Ultimate Tensile Strength" } }) },
  { level: "200", course: "Engineering Mathematics II", code: "MTH 201", year: "2024", topic: "Matrices", type: "MCQ", question: "If matrix A is orthogonal, what is the value of A · Aᵀ?", answer: JSON.stringify({ correct: "D", options: { A: "Null Matrix (0)", B: "Determinant of A", C: "Inverse of A", D: "Identity Matrix (I)" } }) },
  { level: "200", course: "Electrical Circuits", code: "EEE 201", year: "2024", topic: "Thevenin Theorem", type: "MCQ", question: "According to Thevenin theorem, any linear bilateral network can be replaced by an equivalent voltage source in series with what?", answer: JSON.stringify({ correct: "B", options: { A: "A parallel resistor", B: "A series resistor (R_th)", C: "An open circuit", D: "An ideal current source" } }) },

  // 300 Level
  { level: "300", course: "Control Systems", code: "MEE 301", year: "2024", topic: "Transfer Functions", type: "Theory", question: "Define a transfer function. State two assumptions.", answer: "Ratio of Laplace output to input (zero ICs). Assumptions: linear, time-invariant, zero ICs." },
  { level: "300", course: "Control Engineering", code: "EEE 301", year: "2024", topic: "Stability", type: "MCQ", question: "A linear time-invariant system is BIBO stable if all poles of its closed-loop transfer function lie in which region of the s-plane?", answer: JSON.stringify({ correct: "A", options: { A: "Left Half of the s-plane (LHP)", B: "Right Half of the s-plane (RHP)", C: "Directly on the imaginary axis (jω)", D: "At infinity" } }) },
  { level: "300", course: "Engineering Economics", code: "GET 301", year: "2024", topic: "Depreciation", type: "MCQ", question: "Which method of depreciation assumes constant depreciation expense each year throughout the asset's life?", answer: JSON.stringify({ correct: "C", options: { A: "Sum-of-the-Years-Digits", B: "Declining Balance Method", C: "Straight-Line Method", D: "Sinking Fund Method" } }) },
  { level: "300", course: "Fluid Machinery", code: "MEE 304", year: "2024", topic: "Turbines", type: "MCQ", question: "Which of the following is classified as an impulse turbine?", answer: JSON.stringify({ correct: "B", options: { A: "Francis Turbine", B: "Pelton Wheel Turbine", C: "Kaplan Turbine", D: "Propeller Turbine" } }) },

  // 400 & 500 Level samples
  { level: "400", course: "Software Engineering", code: "CSC 401", year: "2024", topic: "SDLC", type: "MCQ", question: "Which software development model emphasizes iterative prototyping and risk analysis in each cycle?", answer: JSON.stringify({ correct: "C", options: { A: "Waterfall Model", B: "V-Model", C: "Spiral Model", D: "Big Bang Model" } }) },
  { level: "500", course: "Engineering Management", code: "GET 501", year: "2024", topic: "Project Planning", type: "MCQ", question: "In Critical Path Method (CPM), activities on the critical path have a total float equal to what?", answer: JSON.stringify({ correct: "A", options: { A: "Zero", B: "One", C: "Negative infinity", D: "Half the project duration" } }) },
];

async function seed() {
  const db = getDb();
  const existing = await db.select().from(questions).limit(1);
  if (existing.length > 0) {
    console.log("Database already seeded, skipping.");
    return;
  }
  await db.insert(questions).values(
    SEED_DATA.map((q) => ({
      ...q,
      status: "approved",
    }))
  );
  console.log(`Seeded ${SEED_DATA.length} past questions into Neon Postgres.`);
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
