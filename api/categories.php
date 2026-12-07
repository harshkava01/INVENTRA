<?php
require_once __DIR__ . '/../includes/bootstrap.php';
require_once __DIR__ . '/../includes/Crud.php';

$columns = ['name','slug','parent_id','description','sort_order','status','image'];

(new Crud($pdo, 'categories', $columns, 'Categories'))->handleRequest();
