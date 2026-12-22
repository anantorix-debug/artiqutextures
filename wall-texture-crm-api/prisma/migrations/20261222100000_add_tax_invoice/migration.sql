-- CreateTable
CREATE TABLE `tax_invoices` (
    `id` VARCHAR(36) NOT NULL,
    `invoiceNumber` VARCHAR(50) NOT NULL,
    `quotationId` VARCHAR(36) NOT NULL,
    `brand` VARCHAR(10) NOT NULL,
    `financialYear` VARCHAR(5) NOT NULL,
    `seq` INTEGER NOT NULL,
    `withGst` BOOLEAN NOT NULL DEFAULT true,
    `invoiceDate` DATETIME(3) NOT NULL,
    `totalAmount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `snapshot` JSON NOT NULL,
    `createdById` VARCHAR(36) NULL,
    `updatedById` VARCHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    UNIQUE INDEX `tax_invoices_invoiceNumber_key`(`invoiceNumber`),
    INDEX `tax_invoices_quotationId_idx`(`quotationId`),
    INDEX `tax_invoices_brand_financialYear_idx`(`brand`, `financialYear`),
    INDEX `tax_invoices_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `tax_invoices` ADD CONSTRAINT `tax_invoices_quotationId_fkey` FOREIGN KEY (`quotationId`) REFERENCES `quotations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
