-- CreateEnum
CREATE TYPE "BusinessCategory" AS ENUM ('CLOTHING', 'JEWELLERY', 'FOOD_SNACKS', 'BEAUTY', 'OTHER');

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN "category" "BusinessCategory" NOT NULL DEFAULT 'OTHER';

