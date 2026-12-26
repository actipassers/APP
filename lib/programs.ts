import { Program } from "./types";

const NCBI = "National Certified Bookkeepers Institute, Inc. (NCBI)";
const IAT = "Institute of Accounting Technologists, Inc. (IAT)";
const IBPTP =
  "Institute of Business Paralegals and Tax Professionals, Inc. (IBPTP)";
const CAIP = "Cost Accounting Institute of the Philippines, Inc. (CAIP)";
const ACIAS =
  "Association of Certified Internal Audit Specialists, Inc. (ACIAS)";

// Seed data. These are also written into the `programs` tab of the master
// sheet on first use, where bank details + fee become editable.
export const PROGRAMS: Program[] = [
  {
    code: "NCB",
    display_name: "National Certified Bookkeepers",
    heading_label: NCBI,
    theme_color: "#0E7490",
    bank_name: "EastWest Banking Corporation / EastWest Bank",
    account_name: "National Certified Bookkeepers Institute Inc. or NCBI",
    account_number: "2000 5657 3398",
    fee: 350,
  },
  {
    code: "CJB",
    display_name: "Certified Junior Bookkeepers",
    heading_label: NCBI,
    theme_color: "#0369A1",
    bank_name: "EastWest Banking Corporation / EastWest Bank",
    account_name: "National Certified Bookkeepers Institute Inc. or NCBI",
    account_number: "2000 5657 3398",
    fee: 350,
  },
  {
    code: "CFRS",
    display_name: "Certified Financial Reporting Specialist",
    heading_label: IAT,
    theme_color: "#7C3AED",
    bank_name: "EastWest Bank",
    account_name: "Institute of Accounting Technologists Inc. or IAT",
    account_number: "2000 5750 7143",
    fee: 350,
  },
  {
    code: "CPS",
    display_name: "Certified Payroll Specialist",
    heading_label: IAT,
    theme_color: "#6D28D9",
    bank_name: "EastWest Bank",
    account_name: "Institute of Accounting Technologists Inc. or IAT",
    account_number: "2000 5750 7143",
    fee: 350,
  },
  {
    code: "CFMA",
    display_name: "Certified Financial Management Accountant",
    heading_label: IAT,
    theme_color: "#5B21B6",
    bank_name: "EastWest Bank",
    account_name: "Institute of Accounting Technologists Inc. or IAT",
    account_number: "2000 5750 7143",
    fee: 350,
  },
  {
    code: "CFAS",
    display_name: "Certified Financial Accounting Specialist",
    heading_label: IAT,
    theme_color: "#4C1D95",
    bank_name: "EastWest Bank",
    account_name: "Institute of Accounting Technologists Inc. or IAT",
    account_number: "2000 5750 7143",
    fee: 350,
  },
  {
    code: "CBLP",
    display_name: "Certified Bookkeeping & Ledger Professional",
    heading_label: IBPTP,
    theme_color: "#B45309",
    bank_name: "EastWest Banking Corporation",
    account_name:
      "Institute of Business Paralegals and Tax Professionals, Inc. or IBPTP",
    account_number: "2000 6868 6287",
    fee: 350,
  },
  {
    code: "CTP",
    display_name: "Certified Tax Professional",
    heading_label: IBPTP,
    theme_color: "#92400E",
    bank_name: "EastWest Banking Corporation",
    account_name:
      "Institute of Business Paralegals and Tax Professionals, Inc. or IBPTP",
    account_number: "2000 6868 6287",
    fee: 350,
  },
  {
    code: "CAS",
    display_name: "Certified Accounting Specialist",
    heading_label: CAIP,
    theme_color: "#047857",
    bank_name: "EastWest Bank",
    account_name: "Cost Accounting Institute of the Philippines, Inc. or CAIP",
    account_number: "2000 5659 1728",
    fee: 350,
  },
  {
    code: "CIAS",
    display_name: "Certified Internal Audit Specialist",
    heading_label: ACIAS,
    theme_color: "#B91C1C",
    bank_name: "EastWest Bank",
    account_name:
      "Association of Certified Internal Audit Specialists Inc. or ACIAS",
    account_number: "2000 5859 3825",
    fee: 350,
  },
  {
    code: "CSA",
    display_name: "Certified Systems Auditor",
    heading_label: ACIAS,
    theme_color: "#991B1B",
    bank_name: "EastWest Bank",
    account_name:
      "Association of Certified Internal Audit Specialists Inc. or ACIAS",
    account_number: "2000 5859 3825",
    fee: 350,
  },
];

export function getProgram(code: string): Program | undefined {
  return PROGRAMS.find((program) => program.code === code);
}
