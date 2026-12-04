-- CreateTable
CREATE TABLE "ResumeImprovement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "resumeId" TEXT NOT NULL,
    "jobMatchId" TEXT,
    "targetJobTitle" TEXT,
    "improvementData" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResumeImprovement_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "ResumeImprovement" ADD CONSTRAINT "ResumeImprovement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResumeImprovement" ADD CONSTRAINT "ResumeImprovement_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "Resume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResumeImprovement" ADD CONSTRAINT "ResumeImprovement_jobMatchId_fkey" FOREIGN KEY ("jobMatchId") REFERENCES "JobMatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
