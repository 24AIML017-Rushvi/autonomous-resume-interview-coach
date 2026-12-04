-- AlterTable
ALTER TABLE "ResumeAnalysis" ADD COLUMN     "breakdown" JSONB,
ADD COLUMN     "detectedSections" JSONB,
ADD COLUMN     "keywordCoverage" INTEGER,
ADD COLUMN     "userId" TEXT;

-- AddForeignKey
ALTER TABLE "ResumeAnalysis" ADD CONSTRAINT "ResumeAnalysis_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
