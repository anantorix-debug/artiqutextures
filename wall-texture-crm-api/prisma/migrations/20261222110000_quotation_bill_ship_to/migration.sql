-- AlterTable
ALTER TABLE `quotations` ADD COLUMN `billTo` JSON NULL,
    ADD COLUMN `shipTo` JSON NULL;
