<?php
declare(strict_types=1);

// Return only confirmed subscription matches for the German catalogue.
function search_subscriptions(array $titles): array {
    $included = [];
    $pending = [];
    foreach ($titles as $item) {
        $key = $item['type'].'-'.$item['id'];
        $cached = cache_read('sf_subscription_de_v1_'.$key);
        if ($cached === null) {
            $pending[$key] = $item;
        } elseif (!empty($cached['included'])) {
            $included[] = $key;
        }
    }

    foreach (array_chunk($pending, 6, true) as $batch) {
        $fields = []; $variables = []; $definitions = [];
        foreach (array_values($batch) as $i => $item) {
            $var = 'title'.$i;
            $definitions[] = '$'.$var.':String!';
            $variables[$var] = $item['title'];
            $type = $item['type'] === 'tv' ? 'SHOW' : 'MOVIE';
            $fields[] = 't'.$i.':popularTitles(country:DE,first:10,filter:{searchQuery:$'.$var.',objectTypes:['.$type.']}) {
                edges { node { ... on MovieOrShow {
                    content(country:DE,language:de) { externalIds { imdbId } }
                    offers(country:DE,platform:WEB) { monetizationType presentationType standardWebURL package { clearName } }
                } } }
            }';
        }
        $json = fetch_json('https://apis.justwatch.com/graphql', [
            'query'=>'query('.implode(',', $definitions).'){'.implode(' ', $fields).'}',
            'variables'=>$variables,
        ], ['Content-Type: application/json']);
        foreach (array_values($batch) as $i => $item) {
            foreach ($json['data']['t'.$i]['edges'] ?? [] as $edge) {
                $node = $edge['node'] ?? [];
                if (($node['content']['externalIds']['imdbId'] ?? null) !== $item['id'] || !is_array($node['offers'] ?? null)) continue;
                $found = false;
                foreach ($node['offers'] as $offer) {
                    if (in_array($offer['monetizationType'] ?? '', ['FLATRATE','SUBSCRIPTION'], true) && usable_german_offer($offer)) {
                        $found = true;
                        break;
                    }
                }
                $key = $item['type'].'-'.$item['id'];
                if ($found) $included[] = $key;
                if ($found || empty($json['errors'])) cache_write('sf_subscription_de_v1_'.$key, ['included'=>$found], 900);
                break;
            }
        }
    }
    return $included;
}
