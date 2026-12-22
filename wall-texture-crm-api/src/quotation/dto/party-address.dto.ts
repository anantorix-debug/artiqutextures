import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * A Bill to / Ship to (site) address block. Stored on the quotation (null = use the
 * customer record) and accepted per Tax Invoice to override it for that invoice only.
 */
export class PartyAddressDto {
  @ApiProperty({ example: 'Infiniti Interiors' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({
    description: 'Contact person, printed as "Kind Attn: …"',
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  attention?: string;

  @ApiPropertyOptional({ description: 'Multi-line address, one line per row' })
  @IsOptional()
  @IsString()
  @MaxLength(600)
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  phone?: string;

  @ApiPropertyOptional({ example: '33BVTPR2309J1Z7' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  gstin?: string;

  @ApiPropertyOptional({
    example: 'Tamil Nadu',
    description: 'Used when there is no GSTIN to read the state from',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string;
}
