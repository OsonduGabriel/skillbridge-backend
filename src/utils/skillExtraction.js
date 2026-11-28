// Find skills named in job text (for example a job title and snippet).
//
// Only skills in the dictionary below can be returned, so nothing is
// invented. Names are written the way people usually write them on a CV,
// and matching.service.js normalizes both sides before comparing.

// [skill name, phrases that mean the same skill]
// Phrases are matched as whole words, ignoring upper/lower case.
export const SKILL_DICTIONARY = [
  // Data and analytics
  ["SQL", ["sql"]],
  ["Python", ["python"]],
  ["Power BI", ["power bi", "powerbi"]],
  ["Tableau", ["tableau"]],
  ["Looker", ["looker", "looker studio"]],
  ["Microsoft Excel", ["microsoft excel", "ms excel", "advanced excel", "excel skills", "excel spreadsheets", "proficient in excel", "proficiency in excel", "knowledge of excel", "experience in excel", "experience with excel"]],
  ["Google Sheets", ["google sheets"]],
  ["Data Analysis", ["data analysis", "data analytics"]],
  ["Data Visualization", ["data visualization", "data visualisation"]],
  ["Statistics", ["statistics", "statistical analysis"]],
  ["ETL", ["etl"]],
  ["Machine Learning", ["machine learning"]],
  ["Deep Learning", ["deep learning"]],
  ["TensorFlow", ["tensorflow"]],
  ["PyTorch", ["pytorch"]],
  ["Pandas", ["pandas"]],
  ["NumPy", ["numpy"]],
  ["Apache Spark", ["apache spark", "pyspark"]],
  ["Hadoop", ["hadoop"]],
  ["Kafka", ["kafka"]],
  ["Google Analytics", ["google analytics"]],

  // Web and software development
  ["JavaScript", ["javascript"]],
  ["TypeScript", ["typescript"]],
  ["React", ["react", "react.js", "reactjs"]],
  ["Next.js", ["next.js", "nextjs"]],
  ["Vue.js", ["vue", "vue.js", "vuejs"]],
  ["Angular", ["angular", "angularjs"]],
  ["Node.js", ["node.js", "nodejs"]],
  ["Express.js", ["express.js", "expressjs"]],
  ["HTML", ["html", "html5"]],
  ["CSS", ["css", "css3"]],
  ["Tailwind CSS", ["tailwind", "tailwind css"]],
  ["PHP", ["php"]],
  ["Laravel", ["laravel"]],
  ["Django", ["django"]],
  ["Flask", ["flask"]],
  ["FastAPI", ["fastapi"]],
  ["Java", ["java"]],
  ["Spring Boot", ["spring boot"]],
  ["C#", ["c#"]],
  [".NET", [".net", "asp.net"]],
  ["C++", ["c++"]],
  ["Ruby on Rails", ["ruby on rails", "rails"]],
  ["Kotlin", ["kotlin"]],
  ["Swift", ["swift"]],
  ["Flutter", ["flutter"]],
  ["React Native", ["react native"]],
  ["REST APIs", ["rest api", "rest apis", "restful api", "restful apis"]],
  ["GraphQL", ["graphql"]],
  ["Git", ["git", "github", "gitlab"]],
  ["Software Testing", ["software testing", "unit testing", "test automation", "qa testing"]],
  ["Selenium", ["selenium"]],

  // Databases and cloud
  ["PostgreSQL", ["postgresql", "postgres"]],
  ["MySQL", ["mysql"]],
  ["MongoDB", ["mongodb"]],
  ["Redis", ["redis"]],
  ["Firebase", ["firebase"]],
  ["AWS", ["aws", "amazon web services"]],
  ["Microsoft Azure", ["azure", "microsoft azure"]],
  ["Google Cloud", ["google cloud", "gcp"]],
  ["Docker", ["docker"]],
  ["Kubernetes", ["kubernetes", "k8s"]],
  ["CI/CD", ["ci/cd", "cicd"]],
  ["Linux", ["linux"]],
  ["Terraform", ["terraform"]],

  // Design
  ["Figma", ["figma"]],
  ["UI/UX Design", ["ui/ux", "ux design", "ui design", "user experience design"]],
  ["Adobe Photoshop", ["photoshop", "adobe photoshop"]],
  ["Adobe Illustrator", ["illustrator", "adobe illustrator"]],

  // Security and IT
  ["Cybersecurity", ["cybersecurity", "cyber security", "information security"]],
  ["Penetration Testing", ["penetration testing", "pentesting"]],
  ["Network Security", ["network security"]],
  ["SIEM", ["siem"]],
  ["Networking", ["tcp/ip", "cisco", "ccna"]],

  // Product, business and marketing
  ["Project Management", ["project management"]],
  ["Agile", ["agile"]],
  ["Scrum", ["scrum"]],
  ["Jira", ["jira"]],
  ["Product Management", ["product management"]],
  ["Business Analysis", ["business analysis", "business analyst"]],
  ["Salesforce", ["salesforce"]],
  ["SAP", ["sap"]],
  ["QuickBooks", ["quickbooks"]],
  ["Financial Modelling", ["financial modelling", "financial modeling"]],
  ["Accounting", ["accounting"]],
  ["Customer Support", ["customer support", "customer service"]],
  ["SEO", ["seo", "search engine optimization", "search engine optimisation"]],
  ["Google Ads", ["google ads", "adwords"]],
  ["Social Media Marketing", ["social media marketing", "social media management"]],
  ["Content Writing", ["content writing", "copywriting"]],
  ["Email Marketing", ["email marketing"]],
];

const escapeRegExp = (value) =>
  value.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

// Build one pattern per skill. A phrase must not be glued to other
// letters, digits, "+" or "#", so "SQL" is not found inside "MySQL".
const compiled = SKILL_DICTIONARY.map(([name, phrases]) => ({
  name,
  pattern: new RegExp(
    `(?<![a-z0-9+#])(?:${phrases
      .map((phrase) => escapeRegExp(phrase.toLowerCase()))
      .join("|")})(?![a-z0-9+#])`
  ),
}));

// Return skill names found in the text, in the order they appear.
//
// A single skill in a short snippet is weak evidence of what a job needs,
// so fewer than `minimum` skills returns an empty list: the job is then
// left unscored instead of getting a misleading score.
export const extractSkills = (
  text,
  { minimum = 2, maximum = 10 } = {}
) => {
  if (typeof text !== "string" || !text.trim()) return [];

  const lower = text.toLowerCase();
  const found = [];

  for (const { name, pattern } of compiled) {
    const match = pattern.exec(lower);

    if (match) found.push({ name, index: match.index });
  }

  if (found.length < minimum) return [];

  return found
    .sort((a, b) => a.index - b.index)
    .slice(0, maximum)
    .map((skill) => skill.name);
};
