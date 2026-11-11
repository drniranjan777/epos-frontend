/**
 * One line that tells products apart. SKUs / part codes are not unique, so wherever a part is
 * picked the list shows more than the code: part number, category, brand and machine model.
 */
export const productDetails = (product) =>
  [product.sku, product.partNumber, product.categoryName, product.brandName, product.machineModel]
    .filter(Boolean)
    .join(' · ');
