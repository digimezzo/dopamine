import { StringUtils } from '../common/utils/string-utils';

export class ClauseCreator {
    public static escapeQuotes(sourceString: string): string {
        const escapedString: string = StringUtils.replaceAll(sourceString, `'`, `''`);

        // SQLite stops reading a query at a null character. Tags can contain these, so they are added using char(0).
        return StringUtils.replaceAll(escapedString, '\0', `' || char(0) || '`);
    }

    public static createTextInClause(columnName: string, clauseItems: string[]): string {
        const quotedClauseItems: string[] = clauseItems.map((item) => `'` + ClauseCreator.escapeQuotes(item) + `'`);
        const commaSeparatedItems: string = quotedClauseItems.join(',');

        return `${columnName} IN (${commaSeparatedItems})`;
    }

    public static createNumericInClause(columnName: string, clauseItems: number[]): string {
        const commaSeparatedItems: string = clauseItems.join(',');

        return `${columnName} IN (${commaSeparatedItems})`;
    }

    public static createOrLikeClause(columnName: string, clauseItems: string[], delimiter: string): string {
        let orLikeClause: string = '';

        orLikeClause += ' (';

        const orClauses: string[] = [];

        for (const clauseItem of clauseItems) {
            if (StringUtils.isNullOrWhiteSpace(clauseItem)) {
                orClauses.push(`(${columnName} IS NULL OR ${columnName}='')`);
            } else {
                orClauses.push(`(LOWER(${columnName}) LIKE LOWER('%${delimiter}${ClauseCreator.escapeQuotes(clauseItem)}${delimiter}%'))`);
            }
        }

        orLikeClause += orClauses.join(' OR ');
        orLikeClause += ')';

        return orLikeClause;
    }
}
