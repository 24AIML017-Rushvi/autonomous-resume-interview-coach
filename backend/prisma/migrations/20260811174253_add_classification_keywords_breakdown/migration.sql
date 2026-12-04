-- AlterTable
ALTER TABLE "ResumeAnalysis" ADD COLUMN     "classification" TEXT,
ADD COLUMN     "matchedKeywords" JSONB,
ADD COLUMN     "scoreBreakdown" JSONB;
