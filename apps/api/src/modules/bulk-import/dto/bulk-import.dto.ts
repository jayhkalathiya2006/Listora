import { ApiProperty } from '@nestjs/swagger';
import { IsObject } from 'class-validator';

export class ValidateMappingDto {
  @ApiProperty({
    example: {
      title: 'Product Name',
      sku: 'SKU',
      description: 'Description',
      category: 'Category',
      price: 'Price',
      stock_quantity: 'Stock',
    },
  })
  @IsObject()
  columnMapping!: Record<string, string>;
}
