import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { TaxInvoiceService } from './tax-invoice.service';
import { GenerateTaxInvoiceDto } from './dto/generate-tax-invoice.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Tax Invoices')
@ApiBearerAuth()
@Controller()
export class TaxInvoiceController {
  constructor(private readonly taxInvoiceService: TaxInvoiceService) {}

  @Post('quotations/:id/tax-invoices')
  @ApiOperation({
    summary:
      'Generate a Tax Invoice (with GST) or Invoice (without GST) from a quotation — numbered per brand per financial year',
  })
  generate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GenerateTaxInvoiceDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.taxInvoiceService.generate(id, dto, userId);
  }

  @Get('quotations/:id/tax-invoices')
  @ApiOperation({ summary: 'List invoices generated from a quotation' })
  listForQuotation(@Param('id', ParseUUIDPipe) id: string) {
    return this.taxInvoiceService.listForQuotation(id);
  }

  @Get('tax-invoices/:id')
  @ApiOperation({ summary: 'Get a single invoice' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.taxInvoiceService.get(id);
  }

  @Delete('tax-invoices/:id')
  @ApiOperation({
    summary: 'Soft delete an invoice (its number is not reused)',
  })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.taxInvoiceService.remove(id, userId);
  }

  @Get('tax-invoices/:id/pdf')
  @ApiOperation({ summary: 'Preview/download the invoice PDF' })
  @ApiQuery({
    name: 'disposition',
    enum: ['inline', 'attachment'],
    required: false,
  })
  async getPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
    @Query('disposition') disposition: 'inline' | 'attachment' = 'inline',
  ) {
    const { buffer, invoiceNumber } =
      await this.taxInvoiceService.generatePdf(id);
    const safeName = invoiceNumber.replace(/[^A-Za-z0-9-]/g, '_');
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${disposition}; filename=invoice-${safeName}.pdf`,
    });
    res.send(buffer);
  }
}
