import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import { PartyAddressDto } from './party-address.dto';

export class GenerateTaxInvoiceDto {
  @ApiPropertyOptional({
    description:
      'true → "Tax Invoice" with CGST/SGST (or IGST); false → plain "Invoice" without GST. Defaults to the quotation\'s GST setting.',
  })
  @IsOptional()
  @IsBoolean()
  withGst?: boolean;

  @ApiPropertyOptional({
    example: '2026-12-16',
    description:
      'Invoice date (defaults to today); decides the financial year in the number',
  })
  @IsOptional()
  @IsDateString()
  invoiceDate?: string;

  @ApiPropertyOptional({
    type: PartyAddressDto,
    description:
      "Buyer (Bill to) for this invoice. Defaults to the quotation's Bill to, else the customer.",
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartyAddressDto)
  billTo?: PartyAddressDto;

  @ApiPropertyOptional({
    type: PartyAddressDto,
    description:
      "Consignee (Ship to) — the work site; its state is the place of supply. Defaults to the quotation's Ship to, else Bill to.",
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartyAddressDto)
  shipTo?: PartyAddressDto;
}
