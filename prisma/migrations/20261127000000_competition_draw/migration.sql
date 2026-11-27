-- CreateTable
CREATE TABLE "GrandPrize" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "GrandPrize_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GrandWinner" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "prizeId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "matchesAttended" INTEGER NOT NULL,
    "status" "WinnerStatus" NOT NULL DEFAULT 'VALID',
    "drawnAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GrandWinner_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GrandPrize_competitionId_idx" ON "GrandPrize"("competitionId");

-- CreateIndex
CREATE INDEX "GrandWinner_competitionId_idx" ON "GrandWinner"("competitionId");

-- CreateIndex
CREATE INDEX "GrandWinner_competitionId_staffId_idx" ON "GrandWinner"("competitionId", "staffId");

-- AddForeignKey
ALTER TABLE "GrandPrize" ADD CONSTRAINT "GrandPrize_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GrandWinner" ADD CONSTRAINT "GrandWinner_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GrandWinner" ADD CONSTRAINT "GrandWinner_prizeId_fkey" FOREIGN KEY ("prizeId") REFERENCES "GrandPrize"("id") ON DELETE CASCADE ON UPDATE CASCADE;

