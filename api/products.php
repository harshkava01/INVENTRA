<?php
require_once __DIR__ . '/../includes/bootstrap.php';
require_once __DIR__ . '/../includes/Crud.php';

$columns = ['sku','barcode','name','description','category','category_id','supplier','supplier_id',
            'unit','price','cost','stock','low_stock_threshold','status','image'];

(new Crud($pdo, 'products', $columns, 'Products'))->handleRequest();
